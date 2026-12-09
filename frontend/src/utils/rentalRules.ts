import { parseEther } from "ethers";
import { RentalState } from "../constants/rental.ts";
import type {
  EquipmentItem,
  Rental,
  RentalContractAction,
} from "../types/rental.ts";

export function addressesMatch(
  firstAddress: string | undefined,
  secondAddress: string,
): boolean {
  return firstAddress?.toLowerCase() === secondAddress.toLowerCase();
}

export function getRentalsForAccount(
  rentals: Rental[],
  equipmentItems: EquipmentItem[],
  accountAddress: string | undefined,
  arbitratorAddress: string,
): Rental[] {
  if (!accountAddress) return [];

  // The arbitrator needs access to rentals to review and resolve disputes.
  if (addressesMatch(accountAddress, arbitratorAddress)) return rentals;

  return rentals.filter((rental) => {
    const equipmentItem = equipmentItems.find(
      (item) => item.equipmentId === rental.equipmentId,
    );

    return (
      addressesMatch(accountAddress, rental.renterAddress) ||
      (equipmentItem !== undefined &&
        addressesMatch(accountAddress, equipmentItem.ownerAddress))
    );
  });
}

export function canAccountReserveEquipment(
  equipmentItem: EquipmentItem,
  accountAddress: string | undefined,
  arbitratorAddress: string,
): boolean {
  return (
    !!accountAddress &&
    equipmentItem.ongoingRentalId === 0n &&
    !addressesMatch(accountAddress, equipmentItem.ownerAddress) &&
    !addressesMatch(accountAddress, arbitratorAddress)
  );
}

export function canAccountWithdrawFunds(
  accountAddress: string | undefined,
  withdrawableBalanceWei: bigint,
): boolean {
  return !!accountAddress && withdrawableBalanceWei > 0n;
}

export function getCurrentRentalDeadline(rental: Rental): bigint {
  switch (rental.state) {
    case RentalState.Reserved:
      return rental.acceptanceDeadline;

    case RentalState.Accepted:
      return rental.collectionDeadline;

    case RentalState.Active:
      return rental.returnDeadline;

    case RentalState.ReturnRequested:
      return rental.inspectionDeadline;

    case RentalState.DeductionProposed:
      return rental.deductionResponseDeadline;

    default:
      return 0n;
  }
}

export function getAvailableRentalActions(
  equipmentItem: EquipmentItem,
  rental: Rental,
  accountAddress: string | undefined,
  arbitratorAddress: string,
  estimatedChainTimestampSeconds: bigint,
): RentalContractAction[] {
  if (!accountAddress || equipmentItem.ongoingRentalId !== rental.rentalId)
    return [];

  const isOwnerAccount = addressesMatch(
    accountAddress,
    equipmentItem.ownerAddress,
  );
  const isRenterAccount = addressesMatch(accountAddress, rental.renterAddress);
  const isRentalParticipant = isOwnerAccount || isRenterAccount;
  const isBeforeRentalDeadline =
    estimatedChainTimestampSeconds < getCurrentRentalDeadline(rental);
  const availableRentalActions: RentalContractAction[] = [];

  switch (rental.state) {
    case RentalState.Reserved:
    case RentalState.Accepted:
      if (
        isBeforeRentalDeadline &&
        rental.state === RentalState.Reserved &&
        isOwnerAccount
      )
        availableRentalActions.push("acceptReservation");

      if (
        isBeforeRentalDeadline &&
        rental.state === RentalState.Accepted &&
        isRenterAccount
      )
        availableRentalActions.push("confirmCollection");

      if (isRentalParticipant)
        availableRentalActions.push("cancelReservation");

      if (isRentalParticipant && !isBeforeRentalDeadline)
        availableRentalActions.push("expireReservation");

      break;

    case RentalState.Active:
      if (isRenterAccount && isBeforeRentalDeadline)
        availableRentalActions.push("reportEquipmentReturned");

      if (isOwnerAccount && !isBeforeRentalDeadline)
        availableRentalActions.push("claimOverdueDeposit");

      break;

    case RentalState.ReturnRequested:
      if (isOwnerAccount && isBeforeRentalDeadline)
        availableRentalActions.push("approveReturn", "proposeDeduction");

      if (isRentalParticipant && !isBeforeRentalDeadline)
        availableRentalActions.push("finalizeUnreviewedReturn");

      break;

    case RentalState.DeductionProposed:
      if (isRenterAccount && isBeforeRentalDeadline)
        availableRentalActions.push("acceptDeduction", "disputeDeduction");

      if (isRentalParticipant && !isBeforeRentalDeadline)
        availableRentalActions.push("finalizeUnansweredDeduction");

      break;

    case RentalState.Disputed:
      if (addressesMatch(accountAddress, arbitratorAddress))
        availableRentalActions.push("resolveDispute");

      break;
  }

  return availableRentalActions;
}

export function parseDepositAllocationWei(
  etherAmountInput: string,
  depositWei: bigint,
  requiresPositiveAmount: boolean,
): bigint {
  if (!/^\d+(\.\d{1,18})?$/.test(etherAmountInput.trim())) {
    throw new Error(
      "Įveskite ETH sumą su tašku ir ne daugiau kaip 18 skaitmenų po jo.",
    );
  }

  const depositAllocationWei = parseEther(etherAmountInput.trim());

  if (
    depositAllocationWei > depositWei ||
    (requiresPositiveAmount
      ? depositAllocationWei <= 0n
      : depositAllocationWei < 0n)
  ) {
    throw new Error(
      requiresPositiveAmount
        ? "Išskaita turi būti didesnė už nulį ir neviršyti užstato."
        : "Savininkui skiriama suma turi būti nuo nulio iki viso užstato.",
    );
  }

  return depositAllocationWei;
}
