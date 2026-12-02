import assert from "node:assert/strict";
import { after, test } from "node:test";
import { network } from "hardhat";

const connection = await network.create();
const { ethers } = connection;
const fee = 100n;
const deposit = 500n;
const payment = fee + deposit;
const state = { Reserved: 0n, Accepted: 1n, Active: 2n, ReturnRequested: 3n, Completed: 6n, Cancelled: 7n };

after(async () => {
  await connection.close();
});

async function setup() {
  const [owner, renter, arbitrator, outsider, deployer] = await ethers.getSigners();
  const contract = await ethers.deployContract("EquipmentRental", [arbitrator.address, 3600, 3600, 3600, 3600], deployer);
  await contract.waitForDeployment();
  const ownerContract = await ethers.getContractAt("EquipmentRental", await contract.getAddress(), owner);
  await (await ownerContract.addItem("Camera", fee, deposit, 86400)).wait();
  return { contract, ownerContract, owner, renter, outsider };
}

test("successful rental allocates the fee and deposit and allows withdrawals", async () => {
  const { contract, ownerContract, owner, renter } = await setup();
  const renterContract = await ethers.getContractAt("EquipmentRental", await contract.getAddress(), renter);
  await (await renterContract.reserve(1, { value: payment })).wait();
  assert.equal((await contract.getRental(1)).state, state.Reserved);
  assert.equal(await contract.isItemAvailable(1), false);

  await (await ownerContract.acceptReservation(1)).wait();
  assert.equal((await contract.getRental(1)).state, state.Accepted);
  await (await renterContract.confirmCollection(1)).wait();
  assert.equal((await contract.getRental(1)).state, state.Active);
  assert.equal((await contract.getRental(1)).escrow, deposit);
  assert.equal(await contract.withdrawalBalances(owner.address), fee);

  // The earned fee can be withdrawn while the deposit is still held.
  await (await ownerContract.withdraw()).wait();
  assert.equal(await contract.withdrawalBalances(owner.address), 0n);
  assert.equal(await ethers.provider.getBalance(await contract.getAddress()), deposit);

  await (await renterContract.reportEquipmentReturned(1)).wait();
  assert.equal((await contract.getRental(1)).state, state.ReturnRequested);
  await (await ownerContract.approveReturn(1)).wait();
  const rental = await contract.getRental(1);
  assert.equal(rental.state, state.Completed);
  assert.equal(rental.escrow, 0n);
  assert.equal(rental.ownerDepositAllocation, 0n);
  assert.equal(rental.renterDepositAllocation, deposit);
  assert.equal(await contract.withdrawalBalances(renter.address), deposit);
  assert.equal(await contract.isItemAvailable(1), true);

  await (await renterContract.withdraw()).wait();
  assert.equal(await contract.withdrawalBalances(renter.address), 0n);
  assert.equal(await ethers.provider.getBalance(await contract.getAddress()), 0n);
});

test("renter cancels before acceptance and owner cancels after acceptance", async () => {
  const { contract, ownerContract, renter } = await setup();
  const renterContract = await ethers.getContractAt("EquipmentRental", await contract.getAddress(), renter);
  await (await renterContract.reserve(1, { value: payment })).wait();
  await (await renterContract.cancelReservation(1)).wait();
  assert.equal((await contract.getRental(1)).state, state.Cancelled);
  assert.equal((await contract.getRental(1)).escrow, 0n);
  assert.equal(await contract.withdrawalBalances(renter.address), payment);
  assert.equal(await contract.isItemAvailable(1), true);

  await (await renterContract.reserve(1, { value: payment })).wait();
  await (await ownerContract.acceptReservation(2)).wait();
  await (await ownerContract.cancelReservation(2)).wait();
  assert.equal((await contract.getRental(2)).state, state.Cancelled);
  assert.equal((await contract.getRental(2)).escrow, 0n);
  assert.equal(await contract.withdrawalBalances(renter.address), 2n * payment);
  assert.equal(await contract.isItemAvailable(1), true);
});

test("rejects self-rental, incorrect payment, unauthorized acceptance and repeated collection", async () => {
  const { contract, ownerContract, renter, outsider } = await setup();
  const renterContract = await ethers.getContractAt("EquipmentRental", await contract.getAddress(), renter);
  await assert.rejects(ownerContract.reserve(1, { value: payment }), /Owner cannot rent own item/);
  await assert.rejects(renterContract.reserve(1, { value: payment - 1n }), /Incorrect payment/);
  await (await renterContract.reserve(1, { value: payment })).wait();
  const outsiderContract = await ethers.getContractAt("EquipmentRental", await contract.getAddress(), outsider);
  await assert.rejects(outsiderContract.acceptReservation(1), /Only item owner/);
  assert.equal((await contract.getRental(1)).state, state.Reserved);
  await (await ownerContract.acceptReservation(1)).wait();
  await (await renterContract.confirmCollection(1)).wait();
  await assert.rejects(renterContract.confirmCollection(1), /Invalid rental state/);
  assert.equal((await contract.getRental(1)).escrow, deposit);
});

test("repeat booking preserves history and earlier unclaimed credits", async () => {
  const { contract, ownerContract, owner, renter } = await setup();
  const renterContract = await ethers.getContractAt("EquipmentRental", await contract.getAddress(), renter);
  await (await renterContract.reserve(1, { value: payment })).wait();
  await (await ownerContract.acceptReservation(1)).wait();
  await (await renterContract.confirmCollection(1)).wait();
  await (await renterContract.reportEquipmentReturned(1)).wait();
  await (await ownerContract.approveReturn(1)).wait();
  const completed = await contract.getRental(1);

  await (await renterContract.reserve(1, { value: payment })).wait();
  assert.equal(await contract.rentalCount(), 2n);
  assert.equal((await contract.getItem(1)).ongoingRentalId, 2n);
  assert.equal((await contract.getRental(2)).state, state.Reserved);
  assert.deepEqual(Array.from(await contract.getRental(1)), Array.from(completed));
  assert.equal(await contract.withdrawalBalances(owner.address), fee);
  assert.equal(await contract.withdrawalBalances(renter.address), deposit);
  assert.equal(await ethers.provider.getBalance(await contract.getAddress()), 2n * payment);
});
