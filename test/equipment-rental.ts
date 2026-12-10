import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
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
  Completed: 6n,
  Cancelled: 7n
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

  const outsiderContract = await ethers.getContractAt(
    "EquipmentRental", await contract.getAddress(), outsider
  );

  return {
    contract, ownerContract, renterContract, arbitratorContract, outsiderContract,
    owner, renter, arbitrator, outsider
  };
}

type Fixture = Awaited<ReturnType<typeof setup>>;

async function reserve(fixture: Fixture, itemId = 1) {
  await (await fixture.renterContract.reserve(itemId, { value: payment })).wait();
}

async function collect(fixture: Fixture) {
  await reserve(fixture);
  await (await fixture.ownerContract.acceptReservation(1)).wait();
  await (await fixture.renterContract.confirmCollection(1)).wait();
}

async function reportReturn(fixture: Fixture) {
  await collect(fixture);
  await (await fixture.renterContract.reportEquipmentReturned(1)).wait();
}

// Compare contract state, not the sender's wallet balance (which may pay gas).
async function snapshot(fixture: Fixture) {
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
  return {
    itemCount, rentalCount, items, rentals,
    balances: await Promise.all([owner, renter, arbitrator, outsider].map(
      (account) => contract.withdrawalBalances(account.address)
    )),
    contractBalance: await ethers.provider.getBalance(await contract.getAddress())
  };
}

async function rejectsWithoutChanges(
  fixture: Fixture, action: () => Promise<unknown>, reason: RegExp
) {
  const before = await snapshot(fixture);
  await assert.rejects(action, reason);
  assert.deepEqual(await snapshot(fixture), before);
}

async function assertSettlement(fixture: Fixture, ownerAmount: bigint) {
  const { contract, owner, renter } = fixture;
  const rental = await contract.getRental(1);
  assert.equal(rental.state, state.Completed);
  assert.equal(rental.escrow, 0n);
  assert.equal(rental.ownerDepositAllocation, ownerAmount);
  assert.equal(rental.renterDepositAllocation, deposit - ownerAmount);
  assert.equal(await contract.withdrawalBalances(owner.address), fee + ownerAmount);
  assert.equal(await contract.withdrawalBalances(renter.address), deposit - ownerAmount);
  assert.equal(await contract.isItemAvailable(1), true);
  assert.equal(await ethers.provider.getBalance(await contract.getAddress()), payment);
}

describe("1. Equipment and reservation", { concurrency: false }, () => {
  test("lists equipment and reserves it for exactly the fee plus deposit", async () => {
    const fixture = await setup();
    const item = await fixture.contract.getItem(1);
    assert.equal(item.owner, fixture.owner.address);
    assert.equal(item.description, "Camera");
    assert.equal(item.rentalFee, fee);
    assert.equal(item.deposit, deposit);
    assert.equal(item.rentalDuration, 86400n);
    await reserve(fixture);
    const rental = await fixture.contract.getRental(1);
    assert.equal(rental.itemId, 1n);
    assert.equal(rental.renter, fixture.renter.address);
    assert.equal(rental.state, state.Reserved);
    assert.equal(rental.escrow, payment);
    assert.equal(await fixture.contract.rentalCount(), 1n);
    assert.equal(await fixture.contract.isItemAvailable(1), false);
  });

  test("rejects empty descriptions, zero terms, and nonexistent item IDs", async () => {
    const fixture = await setup();
    await rejectsWithoutChanges(fixture,
      () => fixture.ownerContract.addItem("", fee, deposit, 86400), /Description must not be empty/);
    for (const terms of [[0n, deposit, 86400n], [fee, 0n, 86400n], [fee, deposit, 0n]]) {
      await rejectsWithoutChanges(fixture,
        () => fixture.ownerContract.addItem("Tripod", ...terms), /Item terms must be positive/);
    }
    for (const itemId of [0, 2]) {
      await rejectsWithoutChanges(fixture,
        () => fixture.renterContract.reserve(itemId, { value: payment }), /Item does not exist/);
      await assert.rejects(fixture.contract.getItem(itemId), /Item does not exist/);
    }
  });

  test("rejects underpayment and overpayment without creating a rental", async () => {
    const fixture = await setup();
    for (const value of [payment - 1n, payment + 1n]) {
      await rejectsWithoutChanges(fixture,
        () => fixture.renterContract.reserve(1, { value }), /Incorrect payment/);
    }
  });

  test("rejects owner and arbitrator reservations and a second reservation of occupied equipment", async () => {
    const fixture = await setup();
    await rejectsWithoutChanges(fixture,
      () => fixture.ownerContract.reserve(1, { value: payment }), /Owner cannot rent own item/);
    await rejectsWithoutChanges(fixture,
      () => fixture.arbitratorContract.reserve(1, { value: payment }), /Arbitrator cannot rent equipment/);
    await reserve(fixture);
    await rejectsWithoutChanges(fixture,
      () => fixture.outsiderContract.reserve(1, { value: payment }), /Item already rented/);
  });

  test("rejects outsider acceptance, collection before acceptance, repeated acceptance, and invalid rental IDs", async () => {
    const fixture = await setup();
    await reserve(fixture);
    await rejectsWithoutChanges(fixture,
      () => fixture.outsiderContract.acceptReservation(1), /Only item owner/);
    await rejectsWithoutChanges(fixture,
      () => fixture.renterContract.confirmCollection(1), /Invalid rental state/);
    for (const rentalId of [0, 2]) {
      await rejectsWithoutChanges(fixture,
        () => fixture.ownerContract.acceptReservation(rentalId), /Rental does not exist/);
    }
    await (await fixture.ownerContract.acceptReservation(1)).wait();
    await rejectsWithoutChanges(fixture,
      () => fixture.ownerContract.acceptReservation(1), /Invalid rental state/);
  });
});

describe("2. Reservation cancellation", { concurrency: false }, () => {
  test("owner cancels a Reserved rental and allocates the full payment to the renter", async () => {
    const fixture = await setup();
    await reserve(fixture);
    await (await fixture.ownerContract.cancelReservation(1)).wait();
    assert.equal((await fixture.contract.getRental(1)).state, state.Cancelled);
    assert.equal((await fixture.contract.getRental(1)).escrow, 0n);
    assert.equal(await fixture.contract.withdrawalBalances(fixture.renter.address), payment);
    assert.equal(await fixture.contract.withdrawalBalances(fixture.owner.address), 0n);
    assert.equal(await fixture.contract.isItemAvailable(1), true);
    assert.equal(await ethers.provider.getBalance(await fixture.contract.getAddress()), payment);
  });

  test("renter cancels an Accepted rental and can withdraw the full refund", async () => {
    const fixture = await setup();
    await reserve(fixture);
    await (await fixture.ownerContract.acceptReservation(1)).wait();
    await (await fixture.renterContract.cancelReservation(1)).wait();
    assert.equal((await fixture.contract.getRental(1)).state, state.Cancelled);
    assert.equal((await fixture.contract.getRental(1)).escrow, 0n);
    assert.equal(await fixture.contract.withdrawalBalances(fixture.renter.address), payment);
    assert.equal(await fixture.contract.withdrawalBalances(fixture.owner.address), 0n);
    assert.equal(await fixture.contract.isItemAvailable(1), true);
    await (await fixture.renterContract.withdraw()).wait();
    assert.equal(await fixture.contract.withdrawalBalances(fixture.renter.address), 0n);
    assert.equal(await ethers.provider.getBalance(await fixture.contract.getAddress()), 0n);
  });

  test("rejects outsider cancellation and cancellation after collection", async () => {
    const fixture = await setup();
    await reserve(fixture);
    await rejectsWithoutChanges(fixture,
      () => fixture.outsiderContract.cancelReservation(1), /Only owner or renter/);
    await (await fixture.ownerContract.acceptReservation(1)).wait();
    await (await fixture.renterContract.confirmCollection(1)).wait();
    await rejectsWithoutChanges(fixture,
      () => fixture.renterContract.cancelReservation(1), /Cannot cancel after collection/);
  });
});

describe("3. Returns and agreed deductions", { concurrency: false }, () => {
  test("clean return allocates the whole deposit to the renter", async () => {
    const fixture = await setup();
    await reportReturn(fixture);
    await (await fixture.ownerContract.approveReturn(1)).wait();
    await assertSettlement(fixture, 0n);
  });

  test("accepted deduction divides the deposit without changing the rental fee", async () => {
    const fixture = await setup();
    await reportReturn(fixture);
    await (await fixture.ownerContract.proposeDeduction(1, 200n)).wait();
    await (await fixture.renterContract.acceptDeduction(1)).wait();
    await assertSettlement(fixture, 200n);
  });

  test("rejects invalid deductions and return or deduction actions by the wrong participant", async () => {
    const fixture = await setup();
    await collect(fixture);
    await rejectsWithoutChanges(fixture,
      () => fixture.ownerContract.reportEquipmentReturned(1), /Only renter/);
    await (await fixture.renterContract.reportEquipmentReturned(1)).wait();
    await rejectsWithoutChanges(fixture,
      () => fixture.renterContract.approveReturn(1), /Only item owner/);
    for (const amount of [0n, deposit + 1n]) {
      await rejectsWithoutChanges(fixture,
        () => fixture.ownerContract.proposeDeduction(1, amount), /Invalid deduction amount/);
    }
    await (await fixture.ownerContract.proposeDeduction(1, 200n)).wait();
    await rejectsWithoutChanges(fixture,
      () => fixture.ownerContract.acceptDeduction(1), /Only renter/);
    await rejectsWithoutChanges(fixture,
      () => fixture.outsiderContract.disputeDeduction(1), /Only renter/);
  });
});

describe("4. Dispute and arbitration", { concurrency: false }, () => {
  test("completes disputed rental, allocates the deposit, and pays both participants once", async () => {
    const fixture = await setup();
    const {
      contract,
      ownerContract,
      renterContract,
      arbitratorContract,
      owner,
      renter
    } = fixture;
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
    await rejectsWithoutChanges(fixture, () => ownerContract.withdraw(), /No funds to withdraw/);
    await rejectsWithoutChanges(fixture, () => renterContract.withdraw(), /No funds to withdraw/);
  });

  test("rejects unauthorized arbitration, excess allocations, and repeated settlement", async () => {
    const fixture = await setup();
    await reportReturn(fixture);
    await (await fixture.ownerContract.proposeDeduction(1, 200n)).wait();
    await (await fixture.renterContract.disputeDeduction(1)).wait();
    for (const participantContract of [fixture.ownerContract, fixture.renterContract, fixture.outsiderContract]) {
      await rejectsWithoutChanges(fixture,
        () => participantContract.resolveDispute(1, 100n), /Only arbitrator/);
    }
    await rejectsWithoutChanges(fixture,
      () => fixture.arbitratorContract.resolveDispute(1, deposit + 1n), /Allocation exceeds deposit/);
    await (await fixture.arbitratorContract.resolveDispute(1, 100n)).wait();
    await rejectsWithoutChanges(fixture,
      () => fixture.arbitratorContract.resolveDispute(1, 100n), /Rental is no longer ongoing/);
  });
});

describe("5. Deadline outcomes", { concurrency: false }, () => {
  const deadlineCases = [
    { name: "unaccepted reservation expires with a full refund", stage: state.Reserved,
      deadline: "acceptanceDeadline", ordinary: ["acceptReservation"],
      ordinaryRole: "ownerContract", finalizer: "expireReservation", reason: /Acceptance deadline passed/ },
    { name: "accepted but uncollected reservation expires with a full refund", stage: state.Accepted,
      deadline: "collectionDeadline", ordinary: ["confirmCollection"],
      ordinaryRole: "renterContract", finalizer: "expireReservation", reason: /Collection deadline passed/ },
    { name: "overdue rental allocates the whole deposit to the owner", stage: state.Active,
      deadline: "returnDeadline", ordinary: ["reportEquipmentReturned"],
      ordinaryRole: "renterContract", finalizer: "claimOverdueDeposit", reason: /Return deadline passed/ },
    { name: "unreviewed return allocates the whole deposit to the renter", stage: state.ReturnRequested,
      deadline: "inspectionDeadline", ordinary: ["approveReturn", "proposeDeduction"],
      ordinaryRole: "ownerContract", finalizer: "finalizeUnreviewedReturn", reason: /Inspection deadline passed/ },
    { name: "unanswered deduction applies the proposed deposit split", stage: state.DeductionProposed,
      deadline: "deductionResponseDeadline", ordinary: ["acceptDeduction", "disputeDeduction"],
      ordinaryRole: "renterContract", finalizer: "finalizeUnansweredDeduction", reason: /Deduction response deadline passed/ }
  ] as const;

  for (const scenario of deadlineCases) {
    test(`${scenario.name}: rejects early finalization and finalizes exactly at the deadline`, async () => {
      const fixture = await setup();
      await reserve(fixture);
      if (scenario.stage >= state.Accepted) await (await fixture.ownerContract.acceptReservation(1)).wait();
      if (scenario.stage >= state.Active) await (await fixture.renterContract.confirmCollection(1)).wait();
      if (scenario.stage >= state.ReturnRequested) await (await fixture.renterContract.reportEquipmentReturned(1)).wait();
      if (scenario.stage >= state.DeductionProposed) await (await fixture.ownerContract.proposeDeduction(1, 200n)).wait();

      const deadline = (await fixture.contract.getRental(1))[scenario.deadline] as bigint;
      await ethers.provider.send("evm_setNextBlockTimestamp", [Number(deadline - 1n)]);
      await ethers.provider.send("evm_mine", []);
      for (const action of scenario.ordinary) {
        const args = action === "proposeDeduction" ? [1, 200n] : [1];
        await fixture[scenario.ordinaryRole].getFunction(action).staticCall(...args);
      }
      await rejectsWithoutChanges(fixture,
        () => fixture.ownerContract.getFunction(scenario.finalizer).staticCall(1), /deadline not reached/);

      const snapshotId = await ethers.provider.send("evm_snapshot", []);
      await ethers.provider.send("evm_setNextBlockTimestamp", [Number(deadline)]);
      await ethers.provider.send("evm_mine", []);
      for (const action of scenario.ordinary) {
        const args = action === "proposeDeduction" ? [1, 200n] : [1];
        await rejectsWithoutChanges(fixture,
          () => fixture[scenario.ordinaryRole].getFunction(action).staticCall(...args), scenario.reason);
      }
      assert.equal(await ethers.provider.send("evm_revert", [snapshotId]), true);
      await ethers.provider.send("evm_setNextBlockTimestamp", [Number(deadline)]);

      const receipt = await (await fixture.ownerContract.getFunction(scenario.finalizer)(
        1, { gasLimit: 1_000_000 }
      )).wait();
      assert.ok(receipt);
      assert.equal((await ethers.provider.getBlock(receipt.blockNumber))?.timestamp, Number(deadline));
      if (scenario.stage <= state.Accepted) {
        assert.equal((await fixture.contract.getRental(1)).state, state.Cancelled);
        assert.equal((await fixture.contract.getRental(1)).escrow, 0n);
        assert.equal(await fixture.contract.isItemAvailable(1), true);
        assert.equal(await fixture.contract.withdrawalBalances(fixture.renter.address), payment);
        assert.equal(await fixture.contract.withdrawalBalances(fixture.owner.address), 0n);
        assert.equal(await ethers.provider.getBalance(await fixture.contract.getAddress()), payment);
      } else {
        const ownerAmount = scenario.stage === state.Active ? deposit
          : scenario.stage === state.DeductionProposed ? 200n : 0n;
        await assertSettlement(fixture, ownerAmount);
      }
    });
  }
});

describe("6. Withdrawals and repeated rentals", { concurrency: false }, () => {
  test("owner withdraws the fee before settlement while the deposit stays in escrow", async () => {
    const fixture = await setup();
    await collect(fixture);
    await (await fixture.ownerContract.withdraw()).wait();
    assert.equal(await fixture.contract.withdrawalBalances(fixture.owner.address), 0n);
    assert.equal((await fixture.contract.getRental(1)).escrow, deposit);
    assert.equal((await fixture.contract.getRental(1)).state, state.Active);
    assert.equal(await ethers.provider.getBalance(await fixture.contract.getAddress()), deposit);
    await rejectsWithoutChanges(fixture, () => fixture.ownerContract.withdraw(), /No funds to withdraw/);
    await rejectsWithoutChanges(fixture, () => fixture.outsiderContract.withdraw(), /No funds to withdraw/);
  });

  test("rentals owned by different accounts keep their state and funds independent", async () => {
    const fixture = await setup();
    await (await fixture.outsiderContract.addItem("Drill", fee, deposit, 7200)).wait();
    await reserve(fixture);
    await reserve(fixture, 2);
    const secondRental = Array.from(await fixture.contract.getRental(2));
    await rejectsWithoutChanges(fixture,
      () => fixture.ownerContract.acceptReservation(2), /Only item owner/);
    await (await fixture.ownerContract.acceptReservation(1)).wait();
    await (await fixture.renterContract.confirmCollection(1)).wait();
    await (await fixture.renterContract.reportEquipmentReturned(1)).wait();
    await (await fixture.ownerContract.approveReturn(1)).wait();
    await (await fixture.ownerContract.withdraw()).wait();
    await (await fixture.renterContract.withdraw()).wait();
    assert.deepEqual(Array.from(await fixture.contract.getRental(2)), secondRental);
    assert.equal(await fixture.contract.isItemAvailable(1), true);
    assert.equal(await fixture.contract.isItemAvailable(2), false);
    assert.equal(await fixture.contract.withdrawalBalances(fixture.outsider.address), 0n);
    assert.equal(await ethers.provider.getBalance(await fixture.contract.getAddress()), payment);
    await (await fixture.outsiderContract.acceptReservation(2)).wait();
    assert.equal((await fixture.contract.getRental(2)).state, state.Accepted);
  });

  test("a new booking preserves completed history and rejects stale rental actions", async () => {
    const fixture = await setup();
    await reportReturn(fixture);
    await (await fixture.ownerContract.approveReturn(1)).wait();
    const completedRental = Array.from(await fixture.contract.getRental(1));
    await reserve(fixture);
    assert.equal(await fixture.contract.rentalCount(), 2n);
    assert.equal((await fixture.contract.getItem(1)).ongoingRentalId, 2n);
    assert.equal((await fixture.contract.getRental(2)).state, state.Reserved);
    assert.deepEqual(Array.from(await fixture.contract.getRental(1)), completedRental);
    await rejectsWithoutChanges(fixture,
      () => fixture.ownerContract.approveReturn(1), /Rental is no longer ongoing/);
    await rejectsWithoutChanges(fixture,
      () => fixture.renterContract.cancelReservation(1), /Rental is no longer ongoing/);
    assert.equal(await fixture.contract.withdrawalBalances(fixture.owner.address), fee);
    assert.equal(await fixture.contract.withdrawalBalances(fixture.renter.address), deposit);
    assert.equal(await ethers.provider.getBalance(await fixture.contract.getAddress()), 2n * payment);
  });
});
