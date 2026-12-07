import { artifacts, network } from "hardhat";
import { mkdir, writeFile } from "node:fs/promises";

const connection = await network.create();

try {
  const { ethers } = connection;
  const [owner, renter, arbitrator, outsider] = await ethers.getSigners();
  const responsePeriod = 3600;
  const rentalDuration = 86400;
  const rentalFee = ethers.parseEther("0.01");
  const deposit = ethers.parseEther("0.1");

  const contract = await ethers.deployContract(
    "EquipmentRental",
    [
      arbitrator.address,
      responsePeriod,
      responsePeriod,
      responsePeriod,
      responsePeriod,
    ],
    owner
  );
  await contract.waitForDeployment();

  await (await contract.addItem("Camera", rentalFee, deposit, rentalDuration)).wait();

  if (connection.networkName === "localhost") {
    const { chainId } = await ethers.provider.getNetwork();

    if (chainId !== 31337n) throw new Error("Expected local chain ID 31337");

    const artifact = await artifacts.readArtifact("EquipmentRental");
    const publicDirectory = new URL("../frontend/public/", import.meta.url);

    await mkdir(publicDirectory, { recursive: true });

    await writeFile(
      new URL("deployment.json", publicDirectory),
      JSON.stringify(
        {
          chainId: Number(chainId),
          contractAddress: await contract.getAddress(),
          abi: artifact.abi,
        },
        null,
        2
      ) + "\n"
    );

    console.log("Frontend configuration: frontend/public/deployment.json");
  }

  console.log(`EquipmentRental: ${await contract.getAddress()}`);
  console.log(`Owner / deployer (account 0): ${owner.address}`);
  console.log(`Renter (account 1): ${renter.address}`);
  console.log(`Arbitrator (account 2): ${arbitrator.address}`);
  console.log(`Unrelated account (account 3): ${outsider.address}`);
  console.log(`Item 1: Camera, fee ${rentalFee} wei, deposit ${deposit} wei`);
  console.log(
    `Rental duration: ${rentalDuration} seconds; response periods: ${responsePeriod} seconds`
  );
} finally {
  await connection.close();
}
