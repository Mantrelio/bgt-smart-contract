import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { network } from "hardhat";

const connection = await network.create();
const { ethers } = connection;

const fee = 100n;
const deposit = 500n;
const payment = fee + deposit;
const period = 3600;
const duration = 86400;

const state = {
  Reserved: 0n,
  Accepted: 1n,
  Active: 2n,
  ReturnRequested: 3n,
  DeductionProposed: 4n,
  Completed: 6n
};

after(async () => {
  await connection.close();
});

async function setup() {
  const [owner, renter, arbitrator, outsider, deployer] = await ethers.getSigners();
  const contract = await ethers.deployContract(
    "EquipmentRental", [arbitrator.address, period, period, period, period], deployer
  );
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  const ownerContract = await ethers.getContractAt("EquipmentRental", address, owner);
  const renterContract = await ethers.getContractAt("EquipmentRental", address, renter);
  const arbitratorContract = await ethers.getContractAt("EquipmentRental", address, arbitrator);
  const outsiderContract = await ethers.getContractAt("EquipmentRental", address, outsider);
  await (await ownerContract.addItem("Camera", fee, deposit, duration)).wait();

  return {
    contract, ownerContract, renterContract, arbitratorContract, outsiderContract,
    owner, renter, arbitrator, outsider
  };
}

type Fixture = Awaited<ReturnType<typeof setup>>;

async function prepareRental(fixture: Fixture, stage: bigint) {
  await (await fixture.renterContract.reserve(1, { value: payment })).wait();
  if (stage >= state.Accepted) await (await fixture.ownerContract.acceptReservation(1)).wait();
  if (stage >= state.Active) await (await fixture.renterContract.confirmCollection(1)).wait();
  if (stage >= state.ReturnRequested) await (await fixture.renterContract.reportEquipmentReturned(1)).wait();
  if (stage >= state.DeductionProposed) await (await fixture.ownerContract.proposeDeduction(1, 200n)).wait();
}

async function snapshot(fixture: Fixture, extraAccounts: string[] = []) {
  const { contract, owner, renter, arbitrator, outsider } = fixture;
  const itemCount = await contract.itemCount() as bigint;
  const rentalCount = await contract.rentalCount() as bigint;
  const items = [];
  const rentals = [];
  for (let id = 1n; id <= itemCount; id++) {
    items.push(Array.from(await contract.getItem(id)));
  }
  for (let id = 1n; id <= rentalCount; id++) {
    rentals.push(Array.from(await contract.getRental(id)));
  }
  const accounts = [owner.address, renter.address, arbitrator.address, outsider.address, ...extraAccounts];
  return {
    itemCount, rentalCount, items, rentals,
    balances: await Promise.all(accounts.map((account) => contract.withdrawalBalances(account))),
    contractBalance: await ethers.provider.getBalance(await contract.getAddress())
  };
}

async function rejectsWithoutChanges(
  fixture: Fixture, action: () => Promise<unknown>, reason: RegExp, extraAccounts: string[] = []
) {
  const before = await snapshot(fixture, extraAccounts);
  await assert.rejects(action, reason);
  assert.deepEqual(await snapshot(fixture, extraAccounts), before);
}

describe("v0.3 review: deployment and arbitrator restrictions", { concurrency: false }, () => {
  test("R1: rejects a zero arbitrator and each zero response period", async () => {
    const [, , arbitrator, , deployer] = await ethers.getSigners();
    await assert.rejects(
      ethers.deployContract("EquipmentRental", [ethers.ZeroAddress, period, period, period, period], deployer),
      /Arbitrator must not be zero/
    );
    for (let index = 0; index < 4; index++) {
      const periods = [period, period, period, period];
      periods[index] = 0;
      await assert.rejects(
        ethers.deployContract("EquipmentRental", [arbitrator.address, ...periods], deployer),
        /Periods must be positive/
      );
    }
  });

  test("R2: arbitrator cannot list equipment or change existing records", async () => {
    const fixture = await setup();
    await rejectsWithoutChanges(fixture, async () => {
      await (await fixture.arbitratorContract.addItem(
        "Tripod", fee, deposit, duration, { gasLimit: 1_000_000 }
      )).wait();
    }, /Arbitrator cannot list equipment/);
  });
});

describe("v0.3 review: deadline permissions and states", { concurrency: false }, () => {
  const scenarios = [
    { name: "unaccepted reservation", stage: state.Reserved,
      deadline: "acceptanceDeadline", action: "expireReservation" },
    { name: "uncollected reservation", stage: state.Accepted,
      deadline: "collectionDeadline", action: "expireReservation" },
    { name: "overdue return", stage: state.Active,
      deadline: "returnDeadline", action: "claimOverdueDeposit" },
    { name: "unreviewed return", stage: state.ReturnRequested,
      deadline: "inspectionDeadline", action: "finalizeUnreviewedReturn" },
    { name: "unanswered deduction", stage: state.DeductionProposed,
      deadline: "deductionResponseDeadline", action: "finalizeUnansweredDeduction" }
  ] as const;

  for (const scenario of scenarios) {
    test(`R3: ${scenario.name} rejects unauthorized and wrong-state finalization`, async () => {
      const invalidFixture = await setup();
      const invalidStage = scenario.action === "expireReservation" ? state.Active : state.Reserved;
      await prepareRental(invalidFixture, invalidStage);
      // Use the correct role so a permission check cannot hide a missing state check.
      await rejectsWithoutChanges(invalidFixture, async () => {
        await (await invalidFixture.ownerContract.getFunction(scenario.action)(
          1, { gasLimit: 1_000_000 }
        )).wait();
      }, /Invalid rental state/);

      const fixture = await setup();
      await prepareRental(fixture, scenario.stage);
      const deadline = (await fixture.contract.getRental(1))[scenario.deadline] as bigint;
      await ethers.provider.send("evm_setNextBlockTimestamp", [Number(deadline)]);
      await ethers.provider.send("evm_mine", []);

      const forbidden = [fixture.outsiderContract, fixture.arbitratorContract];
      if (scenario.stage === state.Active) forbidden.push(fixture.renterContract);
      for (const participant of forbidden) {
        await rejectsWithoutChanges(fixture, async () => {
          await (await participant.getFunction(scenario.action)(1, { gasLimit: 1_000_000 })).wait();
        }, scenario.stage === state.Active ? /Only item owner/ : /Only owner or renter/);
      }

      // Both parties may finalize timeouts, except only the owner may claim an overdue deposit.
      const finalizer = scenario.stage === state.Active ? fixture.ownerContract : fixture.renterContract;
      await (await finalizer.getFunction(scenario.action)(1)).wait();
      assert.equal(await fixture.contract.isItemAvailable(1), true);
      assert.equal((await fixture.contract.getRental(1)).state, scenario.stage <= state.Accepted ? 7n : state.Completed);
      assert.equal((await fixture.contract.getRental(1)).escrow, 0n);
      const ownerAmount = scenario.stage <= state.Accepted ? 0n
        : fee + (scenario.stage === state.Active ? deposit
          : scenario.stage === state.DeductionProposed ? 200n : 0n);
      assert.equal(await fixture.contract.withdrawalBalances(fixture.owner.address), ownerAmount);
      assert.equal(await fixture.contract.withdrawalBalances(fixture.renter.address), payment - ownerAmount);
      assert.equal(await ethers.provider.getBalance(await fixture.contract.getAddress()), payment);
      await rejectsWithoutChanges(fixture, async () => {
        await (await finalizer.getFunction(scenario.action)(1, { gasLimit: 1_000_000 })).wait();
      }, /Rental is no longer ongoing/);
    });
  }
});

describe("v0.3 review: withdrawals and deposit limits", { concurrency: false }, () => {
  test("R4: failed ETH withdrawal preserves the credit, allows retry, and isolates other rentals", async () => {
    const fixture = await setup();
    const receiver = await ethers.deployContract("WithdrawalReceiver", [await fixture.contract.getAddress()]);
    await receiver.waitForDeployment();
    const receiverAddress = await receiver.getAddress();
    await (await receiver.reserve(1, { value: payment })).wait();
    await (await fixture.ownerContract.cancelReservation(1)).wait();
    assert.equal(await fixture.contract.withdrawalBalances(receiverAddress), payment);

    await (await fixture.ownerContract.addItem("Drill", fee, deposit, duration)).wait();
    await (await fixture.renterContract.reserve(2, { value: payment })).wait();
    const receiverBalanceBefore = await ethers.provider.getBalance(receiverAddress);
    await rejectsWithoutChanges(fixture, async () => {
      await (await receiver.withdraw({ gasLimit: 1_000_000 })).wait();
    }, /Withdrawal transfer failed/, [receiverAddress]);
    assert.equal(await ethers.provider.getBalance(receiverAddress), receiverBalanceBefore);

    // A rejecting recipient cannot block another renter's refund.
    await (await fixture.renterContract.cancelReservation(2)).wait();
    await (await fixture.renterContract.withdraw()).wait();
    assert.equal(await fixture.contract.withdrawalBalances(fixture.renter.address), 0n);
    assert.equal(await ethers.provider.getBalance(await fixture.contract.getAddress()), payment);

    await (await receiver.setRejectPayment(false)).wait();
    const otherRentalAfterRefund = Array.from(await fixture.contract.getRental(2));
    await (await receiver.withdraw()).wait();
    assert.equal(await ethers.provider.getBalance(receiverAddress), receiverBalanceBefore + payment);
    assert.equal(await fixture.contract.withdrawalBalances(receiverAddress), 0n);
    assert.equal(await ethers.provider.getBalance(await fixture.contract.getAddress()), 0n);
    assert.deepEqual(Array.from(await fixture.contract.getRental(2)), otherRentalAfterRefund);
    await rejectsWithoutChanges(fixture, async () => {
      await (await receiver.withdraw({ gasLimit: 1_000_000 })).wait();
    }, /No funds to withdraw/, [receiverAddress]);
  });

  for (const ownerAllocation of [0n, deposit]) {
    test(`R5: arbitration accepts owner allocation ${ownerAllocation} wei`, async () => {
      const fixture = await setup();
      await prepareRental(fixture, state.DeductionProposed);
      await (await fixture.renterContract.disputeDeduction(1)).wait();
      await (await fixture.arbitratorContract.resolveDispute(1, ownerAllocation)).wait();
      const rental = await fixture.contract.getRental(1);
      assert.equal(rental.state, state.Completed);
      assert.equal(rental.escrow, 0n);
      assert.equal(rental.ownerDepositAllocation, ownerAllocation);
      assert.equal(rental.renterDepositAllocation, deposit - ownerAllocation);
      assert.equal(await fixture.contract.withdrawalBalances(fixture.owner.address), fee + ownerAllocation);
      assert.equal(await fixture.contract.withdrawalBalances(fixture.renter.address), deposit - ownerAllocation);
      assert.equal(await fixture.contract.withdrawalBalances(fixture.arbitrator.address), 0n);
      assert.equal(await fixture.contract.isItemAvailable(1), true);
      assert.equal(await ethers.provider.getBalance(await fixture.contract.getAddress()), payment);
    });
  }
});
