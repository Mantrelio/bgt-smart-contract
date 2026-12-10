import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { Interface, JsonRpcProvider, formatEther } from "ethers";
import type { LogDescription, TransactionReceipt } from "ethers";

const actions = [
  {
    function: "reserve",
    event: "ReservationCreated",
    hash: "0x42b34bf4d59f2b30ceac2082638a4c735175245dc9c3dfb97aa93af4dbabc8c2",
  },
  {
    function: "acceptReservation",
    event: "ReservationAccepted",
    hash: "0x96bb442c702118a736f6ff2a01b8db51b18c682994d20aa5d29521ef82a39e68",
  },
  {
    function: "withdraw",
    event: "Withdrawal",
    hash: "0x6bc7e8a9d92ddfa4008c3f9016a9faa34d3e782b0c60c8e804cb861ed23ac8c2",
  },
];

type ImmutableReferences = Record<string, { start: number; length: number }[]>;

async function main() {
  const rpcUrl = process.env.SEPOLIA_RPC_URL;
  if (!rpcUrl) {
    console.error("Set SEPOLIA_RPC_URL in .env.");
    process.exitCode = 1;
    return;
  }

  const deploymentFile = new URL("../deployments/sepolia.json", import.meta.url);
  const deployment = JSON.parse(await readFile(deploymentFile, "utf8"));
  const contractAddress: string = deployment.contractAddress;
  const contractInterface = new Interface(deployment.abi);
  const provider = new JsonRpcProvider(rpcUrl);

  try {
    const network = await provider.getNetwork();
    assert.equal(network.chainId, 11155111n);

    const transactions = [];
    for (const action of actions) {
      const measurement = await measureTransaction(
        provider, contractInterface, contractAddress, action,
      );
      transactions.push(measurement);
    }

    // Read the state at the owner withdrawal, after the rental was completed.
    const blockNumber = transactions[transactions.length - 1]!.blockNumber;
    await checkDeployedCode(provider, contractAddress, blockNumber);
    const ethCall = await readRental(provider, contractInterface, contractAddress, blockNumber);
    const sourceRevision = execFileSync(
      "git", ["log", "-1", "--format=%H", "--", "contracts/EquipmentRental.sol"],
      { encoding: "utf8" },
    ).trim();

    const report = {
      network: "sepolia",
      chainId: 11155111,
      contractAddress,
      sourceRevision,
      compiler: "0.8.28",
      runtimeMatchesArtifactExceptImmutables: true,
      measurement: "Whole transaction receipt, including intermediary execution where present",
      transactions,
      ethCall,
    };
    const outputFile = new URL("../docs/gas-analysis.json", import.meta.url);
    const json = JSON.stringify(report, serializeBigInt, 2) + "\n";
    await writeFile(outputFile, json);

    const tableRows = [];
    for (const transaction of transactions) {
      tableRows.push({
        function: transaction.function,
        gasUsed: transaction.gasUsed.toString(),
        effectiveGasPrice: transaction.effectiveGasPrice.toString(),
        feeEth: transaction.feeEth,
        intermediary: transaction.intermediary,
      });
    }
    console.table(tableRows);
    console.log(`getRental(1): state=${ethCall.decoded.state}, escrow=${ethCall.decoded.escrow}; block=${blockNumber}`);
    console.log("Evidence saved to docs/gas-analysis.json");
  } finally {
    provider.destroy();
  }
}

async function measureTransaction(
  provider: JsonRpcProvider,
  contractInterface: Interface,
  contractAddress: string,
  action: (typeof actions)[number],
) {
  const transaction = await provider.getTransaction(action.hash);
  const receipt = await provider.getTransactionReceipt(action.hash);
  assert.ok(transaction, `Missing transaction: ${action.hash}`);
  assert.ok(receipt, `Missing receipt: ${action.hash}`);
  assert.equal(receipt.status, 1);

  const event = findContractEvent(
    receipt, contractInterface, contractAddress, action.event,
  );
  checkScenarioEvent(event);

  const eventArguments: Record<string, unknown> = {};
  for (let index = 0; index < event.fragment.inputs.length; index++) {
    const input = event.fragment.inputs[index]!;
    eventArguments[input.name] = event.args[index];
  }

  // ethers v6 calls the receipt's effectiveGasPrice field gasPrice.
  const feeWei = receipt.gasUsed * receipt.gasPrice;
  assert.equal(receipt.fee, feeWei);

  return {
    function: action.function,
    hash: action.hash,
    blockNumber: receipt.blockNumber,
    blockHash: receipt.blockHash,
    status: receipt.status,
    to: transaction.to,
    intermediary: transaction.to?.toLowerCase() !== contractAddress.toLowerCase(),
    gasUsed: receipt.gasUsed,
    effectiveGasPrice: receipt.gasPrice,
    feeWei,
    feeEth: formatEther(feeWei),
    outerValueWei: transaction.value,
    event: event.name,
    eventArguments,
  };
}

function findContractEvent(
  receipt: TransactionReceipt,
  contractInterface: Interface,
  contractAddress: string,
  eventName: string,
): LogDescription {
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== contractAddress.toLowerCase()) continue;

    const event = contractInterface.parseLog(log);
    if (event?.name === eventName) return event;
  }
  assert.fail(`Missing ${eventName} from EquipmentRental`);
}

function checkScenarioEvent(event: LogDescription) {
  if (event.name === "ReservationCreated") {
    assert.equal(event.args.rentalId, 1n);
    assert.equal(event.args.payment, 1_100_000_000_000_000n);
  } else if (event.name === "ReservationAccepted") {
    assert.equal(event.args.rentalId, 1n);
  } else if (event.name === "Withdrawal") {
    const expectedOwner = "0xde7c622947b4be44882142cd0dffa0f08023df7d";
    assert.equal(event.args.recipient.toLowerCase(), expectedOwner);
    assert.equal(event.args.amount, 150_000_000_000_000n);
  }
}

async function checkDeployedCode(
  provider: JsonRpcProvider,
  contractAddress: string,
  blockNumber: number,
) {
  const artifactFile = new URL(
    "../artifacts/contracts/EquipmentRental.sol/EquipmentRental.json", import.meta.url,
  );
  const artifact = JSON.parse(await readFile(artifactFile, "utf8"));
  const deployedCode = await provider.getCode(contractAddress, blockNumber);
  const references: ImmutableReferences = artifact.immutableReferences;

  assert.equal(
    withoutImmutables(deployedCode, references),
    withoutImmutables(artifact.deployedBytecode, references),
    "Deployed runtime differs from the compiled contract",
  );
}

function withoutImmutables(bytecode: string, references: ImmutableReferences): string {
  const bytes = Buffer.from(bytecode.slice(2), "hex");

  // Constructor values are embedded in runtime code. Ignore only those locations.
  for (const locations of Object.values(references)) {
    for (const location of locations) {
      bytes.fill(0, location.start, location.start + location.length);
    }
  }
  return bytes.toString("hex");
}

async function readRental(
  provider: JsonRpcProvider,
  contractInterface: Interface,
  contractAddress: string,
  blockNumber: number,
) {
  // JSON-RPC expects the block number as a hexadecimal string.
  const blockTag = `0x${blockNumber.toString(16)}`;
  const call = {
    to: contractAddress,
    data: contractInterface.encodeFunctionData("getRental", [1]),
  };
  const response: string = await provider.send("eth_call", [call, blockTag]);
  const rental = contractInterface.decodeFunctionResult("getRental", response)[0];

  assert.equal(rental.state, 6n); // Completed
  assert.equal(rental.escrow, 0n);
  assert.equal(rental.ownerDepositAllocation, 50_000_000_000_000n);
  assert.equal(rental.renterDepositAllocation, 950_000_000_000_000n);

  return {
    method: "eth_call",
    params: [call, blockTag],
    blockNumber,
    response,
    decoded: {
      itemId: rental.itemId,
      renter: rental.renter,
      state: rental.state,
      escrow: rental.escrow,
      ownerDepositAllocation: rental.ownerDepositAllocation,
      renterDepositAllocation: rental.renterDepositAllocation,
    },
  };
}

function serializeBigInt(_key: string, value: unknown): unknown {
  // JSON has no bigint type, so preserve exact values as decimal strings.
  if (typeof value === "bigint") return value.toString();
  return value;
}

try {
  await main();
} catch (error) {
  // RPC errors may include the credential-bearing URL; do not print them verbatim.
  if (error instanceof assert.AssertionError) {
    console.error(error.message);
  } else {
    console.error("Analysis failed. Check RPC access, historical state availability, and compiled artifacts.");
  }
  process.exitCode = 1;
}
