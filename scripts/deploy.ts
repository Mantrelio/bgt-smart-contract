import { artifacts, network } from "hardhat";
import { mkdir, writeFile } from "node:fs/promises";
import { getDeploymentSettings } from "./deployment-settings.js";

const connection = await network.create();

try {
  const { ethers } = connection;
  const [owner, renter, localArbitrator, outsider] = await ethers.getSigners();
  if (!owner) throw new Error("No deployment account is configured.");
  const { chainId } = await ethers.provider.getNetwork();
  const isSepolia = connection.networkName === "sepolia";
  const { arbitratorAddress, responsePeriod, rentalDuration, rentalFee, deposit } =
    getDeploymentSettings(
      connection.networkName,
      chainId,
      owner.address,
      isSepolia ? process.env.SEPOLIA_ARBITRATOR_ADDRESS : localArbitrator?.address,
    );
  const constructorArguments = [
    arbitratorAddress,
    responsePeriod,
    responsePeriod,
    responsePeriod,
    responsePeriod,
  ];

  const contract = await ethers.deployContract(
    "EquipmentRental",
    constructorArguments,
    owner
  );
  console.log(`Deployment transaction: ${contract.deploymentTransaction()?.hash}`);
  await contract.waitForDeployment();
  console.log(`Network: ${connection.networkName} (${chainId})`);
  console.log(`EquipmentRental: ${await contract.getAddress()}`);
  console.log(`Owner / deployer: ${owner.address}`);
  console.log(`Arbitrator: ${arbitratorAddress}`);
  console.log(`Constructor arguments: ${JSON.stringify(constructorArguments)}`);

  // Save the address before seeding, so a failed seed can be retried through the DApp.
  if (connection.networkName === "localhost" || isSepolia) {
    const artifact = await artifacts.readArtifact("EquipmentRental");
    const deploymentJson = JSON.stringify(
      {
        chainId: Number(chainId),
        contractAddress: await contract.getAddress(),
        abi: artifact.abi,
      },
      null,
      2,
    ) + "\n";
    if (isSepolia) {
      const deploymentDirectory = new URL("../deployments/", import.meta.url);
      await mkdir(deploymentDirectory, { recursive: true });
      await writeFile(new URL("sepolia.json", deploymentDirectory), deploymentJson);
      console.log("Public deployment configuration: deployments/sepolia.json");
    }
    const publicDirectory = new URL("../frontend/public/", import.meta.url);

    await mkdir(publicDirectory, { recursive: true });

    await writeFile(
      new URL("deployment.json", publicDirectory),
      deploymentJson
    );

    console.log("Frontend configuration: frontend/public/deployment.json");
  }

  const seedTransaction = await contract.addItem(
    "Camera", rentalFee, deposit, rentalDuration,
  );
  console.log(`Seed transaction: ${seedTransaction.hash}`);
  const seedReceipt = await seedTransaction.wait();
  if (!seedReceipt || seedReceipt.status !== 1) throw new Error("Seeding failed.");

  if (!isSepolia) {
    console.log(`Renter (account 1): ${renter.address}`);
    console.log(`Arbitrator (account 2): ${localArbitrator.address}`);
    console.log(`Unrelated account (account 3): ${outsider.address}`);
  }
  console.log(`Item 1: Camera, fee ${rentalFee} wei, deposit ${deposit} wei`);
  console.log(
    `Rental duration: ${rentalDuration} seconds; response periods: ${responsePeriod} seconds`
  );
} finally {
  await connection.close();
}
