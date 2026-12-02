import { network } from "hardhat";

const connection = await network.create();

try {
  const { ethers } = connection;
  const [owner, renter, arbitrator, outsider] = await ethers.getSigners();
  const responsePeriod = 3600;
  const rentalDuration = 86400;
  const rentalFee = ethers.parseEther("0.01");
  const deposit = ethers.parseEther("0.1");

  const contract = await ethers.deployContract("EquipmentRental", [
    arbitrator.address,
    responsePeriod,
    responsePeriod,
    responsePeriod,
    responsePeriod,
  ], owner);
  await contract.waitForDeployment();
  await (await contract.addItem("Camera", rentalFee, deposit, rentalDuration)).wait();

  console.log(`EquipmentRental: ${await contract.getAddress()}`);
  console.log(`Owner / deployer (account 0): ${owner.address}`);
  console.log(`Renter (account 1): ${renter.address}`);
  console.log(`Arbitrator (account 2): ${arbitrator.address}`);
  console.log(`Unrelated account (account 3): ${outsider.address}`);
  console.log(`Item 1: Camera, fee ${rentalFee} wei, deposit ${deposit} wei`);
  console.log(`Rental duration: ${rentalDuration} seconds; response periods: ${responsePeriod} seconds`);
} finally {
  await connection.close();
}
