import { Contract, Interface, ZeroAddress, getAddress } from "ethers";
import type { BrowserProvider, InterfaceAbi } from "ethers";
import {
  LOCAL_HARDHAT_CHAIN_ID,
  rentalActionLabels,
} from "../constants/rental.ts";
import type { EquipmentItem, Rental } from "../types/rental.ts";

export interface ContractDeploymentConfiguration {
  chainId: number;
  contractAddress: string;
  abi: InterfaceAbi;
}

export interface EquipmentRentalSnapshot {
  equipmentItems: EquipmentItem[];
  rentals: Rental[];
  arbitratorAddress: string;
  withdrawableBalanceWei: bigint;
  blockTimestampSeconds: bigint;
  blockNumber: number;
}

export function validateContractDeployment(
  deploymentJson: unknown,
): ContractDeploymentConfiguration {
  const deploymentConfiguration =
    deploymentJson as Partial<ContractDeploymentConfiguration> | null;

  if (
    !deploymentConfiguration ||
    deploymentConfiguration.chainId !== Number(LOCAL_HARDHAT_CHAIN_ID) ||
    typeof deploymentConfiguration.contractAddress !== "string" ||
    !Array.isArray(deploymentConfiguration.abi)
  ) {
    throw new Error(
      "Neteisingas deployment.json: reikia chainId 31337, contractAddress ir ABI.",
    );
  }

  const contractAddress = getAddress(deploymentConfiguration.contractAddress);

  if (contractAddress === ZeroAddress)
    throw new Error("Sutarties adresas negali būti nulinis.");

  const contractInterface = new Interface(deploymentConfiguration.abi);
  const requiredContractFunctions = [
    ...Object.keys(rentalActionLabels),
    "itemCount",
    "rentalCount",
    "getItem",
    "getRental",
    "arbitrator",
    "withdrawalBalances",
  ];

  for (const functionName of requiredContractFunctions) {
    if (!contractInterface.getFunction(functionName))
      throw new Error(`ABI trūksta funkcijos ${functionName}.`);
  }

  return {
    chainId: deploymentConfiguration.chainId,
    contractAddress,
    abi: deploymentConfiguration.abi,
  };
}

export async function loadContractDeployment(): Promise<ContractDeploymentConfiguration> {
  const deploymentResponse = await fetch("/deployment.json", {
    cache: "no-store",
  });

  if (!deploymentResponse.ok) throw new Error("Nepavyko gauti deployment.json.");

  try {
    return validateContractDeployment(await deploymentResponse.json());
  } catch (error) {
    if (error instanceof SyntaxError)
      throw new Error(
        "Nerastas deployment.json. Įdiekite sutartį vietiniame tinkle.",
      );

    throw error;
  }
}

export async function readEquipmentRentalSnapshot(
  blockchainProvider: BrowserProvider,
  deploymentConfiguration: ContractDeploymentConfiguration,
  accountAddress?: string,
): Promise<EquipmentRentalSnapshot> {
  const latestBlock = await blockchainProvider.getBlock("latest");

  if (!latestBlock) throw new Error("Nepavyko gauti naujausio bloko.");

  const blockTag = latestBlock.number;
  const contractBytecode = await blockchainProvider.getCode(
    deploymentConfiguration.contractAddress,
    blockTag,
  );

  if (contractBytecode === "0x") {
    throw new Error(
      "Šiuo adresu sutarties nėra. Paleiskite mazgą, iš naujo įdiekite sutartį ir atnaujinkite puslapį.",
    );
  }

  const equipmentRentalContract = new Contract(
    deploymentConfiguration.contractAddress,
    deploymentConfiguration.abi,
    blockchainProvider,
  );
  const [
    equipmentCount,
    rentalCount,
    arbitratorAddress,
    withdrawableBalanceWei,
  ] = await Promise.all([
    equipmentRentalContract.itemCount({ blockTag }) as Promise<bigint>,
    equipmentRentalContract.rentalCount({ blockTag }) as Promise<bigint>,
    equipmentRentalContract.arbitrator({ blockTag }) as Promise<string>,
    accountAddress
      ? (equipmentRentalContract.withdrawalBalances(accountAddress, {
          blockTag,
        }) as Promise<bigint>)
      : Promise.resolve(0n),
  ]);

  const equipmentItems: EquipmentItem[] = [];
  const rentals: Rental[] = [];

  for (let equipmentId = 1n; equipmentId <= equipmentCount; equipmentId++) {
    const equipmentRecord = await equipmentRentalContract.getItem(equipmentId, {
      blockTag,
    });

    equipmentItems.push({
      equipmentId,
      ownerAddress: equipmentRecord.owner,
      description: equipmentRecord.description,
      rentalFeeWei: equipmentRecord.rentalFee,
      depositWei: equipmentRecord.deposit,
      rentalDurationSeconds: equipmentRecord.rentalDuration,
      ongoingRentalId: equipmentRecord.ongoingRentalId,
    });
  }

  for (let rentalId = 1n; rentalId <= rentalCount; rentalId++) {
    const rentalRecord = await equipmentRentalContract.getRental(rentalId, {
      blockTag,
    });

    rentals.push({
      rentalId,
      equipmentId: rentalRecord.itemId,
      renterAddress: rentalRecord.renter,
      state: Number(rentalRecord.state),
      acceptanceDeadline: rentalRecord.acceptanceDeadline,
      collectionDeadline: rentalRecord.collectionDeadline,
      returnDeadline: rentalRecord.returnDeadline,
      inspectionDeadline: rentalRecord.inspectionDeadline,
      deductionResponseDeadline: rentalRecord.deductionResponseDeadline,
      proposedDeductionWei: rentalRecord.proposedDeduction,
      disputeReason: Number(rentalRecord.disputeReason),
      escrowBalanceWei: rentalRecord.escrow,
      ownerDepositAllocationWei: rentalRecord.ownerDepositAllocation,
      renterDepositAllocationWei: rentalRecord.renterDepositAllocation,
    });
  }

  return {
    equipmentItems,
    rentals,
    arbitratorAddress,
    withdrawableBalanceWei,
    blockTimestampSeconds: BigInt(latestBlock.timestamp),
    blockNumber: latestBlock.number,
  };
}
