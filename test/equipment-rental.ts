import assert from "node:assert/strict";
import { after, test } from "node:test";
import { network } from "hardhat";

const connection = await network.create();
const { ethers } = connection;

const fee = 100n;
const deposit = 500n;
const payment = fee + deposit;

const state = {
  Reserved: 0n,
  Accepted: 1n,
  Active: 2n,
  ReturnRequested: 3n,
  DeductionProposed: 4n,
  Disputed: 5n,
  Completed: 6n
};

after(async () => {
  await connection.close();
});

async function setup() {
  const [owner, renter, arbitrator, outsider, deployer] = await ethers.getSigners();

  const contract = await ethers.deployContract(
    "EquipmentRental",
    [arbitrator.address, 3600, 3600, 3600, 3600],
    deployer
  );
  await contract.waitForDeployment();

  const ownerContract = await ethers.getContractAt(
    "EquipmentRental",
    await contract.getAddress(),
    owner
  );
  await (await ownerContract.addItem("Camera", fee, deposit, 86400)).wait();

  const renterContract = await ethers.getContractAt(
    "EquipmentRental",
    await contract.getAddress(),
    renter
  );
  const arbitratorContract = await ethers.getContractAt(
    "EquipmentRental",
    await contract.getAddress(),
    arbitrator
  );

  return { contract, ownerContract, renterContract, arbitratorContract, owner, renter, outsider };
}

test("full main scenario: listing, rental, disputed deduction, arbitration and withdrawals", async () => {
  const {
    contract,
    ownerContract,
    renterContract,
    arbitratorContract,
    owner,
    renter
  } = await setup();
  const ownerAllocation = 100n;
  const renterAllocation = deposit - ownerAllocation;

  assert.equal((await contract.getItem(1)).owner, owner.address);
  assert.equal(await contract.isItemAvailable(1), true);

  await (await renterContract.reserve(1, { value: payment })).wait();
  assert.equal((await contract.getRental(1)).state, state.Reserved);
  assert.equal((await contract.getRental(1)).escrow, payment);
  assert.equal(await contract.isItemAvailable(1), false);

  await (await ownerContract.acceptReservation(1)).wait();
  assert.equal((await contract.getRental(1)).state, state.Accepted);

  await (await renterContract.confirmCollection(1)).wait();
  assert.equal((await contract.getRental(1)).state, state.Active);
  assert.equal((await contract.getRental(1)).escrow, deposit);
  assert.equal(await contract.withdrawalBalances(owner.address), fee);

  await (await renterContract.reportEquipmentReturned(1)).wait();
  assert.equal((await contract.getRental(1)).state, state.ReturnRequested);

  await (await ownerContract.proposeDeduction(1, 200)).wait();
  assert.equal((await contract.getRental(1)).state, state.DeductionProposed);
  assert.equal((await contract.getRental(1)).proposedDeduction, 200n);

  await (await renterContract.disputeDeduction(1)).wait();
  assert.equal((await contract.getRental(1)).state, state.Disputed);
  assert.equal((await contract.getRental(1)).escrow, deposit);
  assert.equal(await contract.withdrawalBalances(owner.address), fee);
  assert.equal(await contract.withdrawalBalances(renter.address), 0n);

  await (await arbitratorContract.resolveDispute(1, ownerAllocation)).wait();
  const rental = await contract.getRental(1);

  assert.equal(rental.state, state.Completed);
  assert.equal(rental.escrow, 0n);
  assert.equal(rental.ownerDepositAllocation, ownerAllocation);
  assert.equal(rental.renterDepositAllocation, renterAllocation);
  assert.equal(await contract.withdrawalBalances(owner.address), fee + ownerAllocation);
  assert.equal(await contract.withdrawalBalances(renter.address), renterAllocation);
  assert.equal(await contract.isItemAvailable(1), true);

  const ownerBalanceBefore = await ethers.provider.getBalance(owner.address);
  const ownerReceipt = await (await ownerContract.withdraw()).wait();
  assert.ok(ownerReceipt);
  assert.equal(
    await ethers.provider.getBalance(owner.address),
    ownerBalanceBefore + fee + ownerAllocation - ownerReceipt.fee
  );
  assert.equal(await contract.withdrawalBalances(owner.address), 0n);
  assert.equal(await ethers.provider.getBalance(await contract.getAddress()), renterAllocation);

  const renterBalanceBefore = await ethers.provider.getBalance(renter.address);
  const renterReceipt = await (await renterContract.withdraw()).wait();
  assert.ok(renterReceipt);
  assert.equal(
    await ethers.provider.getBalance(renter.address),
    renterBalanceBefore + renterAllocation - renterReceipt.fee
  );
  assert.equal(await contract.withdrawalBalances(renter.address), 0n);
  assert.equal(await ethers.provider.getBalance(await contract.getAddress()), 0n);
});

test("rejects underpayment and overpayment", async () => {
  const { contract, renterContract } = await setup();

  for (const incorrectPayment of [payment - 1n, payment + 1n]) {
    await assert.rejects(
      renterContract.reserve(1, { value: incorrectPayment }),
      /Incorrect payment/
    );
  }

  assert.equal(await contract.rentalCount(), 0n);
  assert.equal(await contract.isItemAvailable(1), true);
  assert.equal(await ethers.provider.getBalance(await contract.getAddress()), 0n);
});

test("rejects reservation acceptance by an unrelated account", async () => {
  const { contract, renterContract, owner, renter, outsider } = await setup();

  await (await renterContract.reserve(1, { value: payment })).wait();
  const rentalBefore = await contract.getRental(1);
  const outsiderContract = await ethers.getContractAt(
    "EquipmentRental",
    await contract.getAddress(),
    outsider
  );

  await assert.rejects(outsiderContract.acceptReservation(1), /Only item owner/);

  assert.deepEqual(Array.from(await contract.getRental(1)), Array.from(rentalBefore));
  assert.equal(await contract.withdrawalBalances(owner.address), 0n);
  assert.equal(await contract.withdrawalBalances(renter.address), 0n);
  assert.equal(await ethers.provider.getBalance(await contract.getAddress()), payment);
});
