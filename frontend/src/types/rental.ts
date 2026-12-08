import type { rentalActionLabels } from "../constants/rental.ts";

export interface EquipmentItem {
  equipmentId: bigint;
  ownerAddress: string;
  description: string;
  rentalFeeWei: bigint;
  depositWei: bigint;
  rentalDurationSeconds: bigint;
  ongoingRentalId: bigint;
}

export interface EquipmentListingTerms {
  description: string;
  rentalFeeWei: bigint;
  depositWei: bigint;
  rentalDurationSeconds: bigint;
}

export interface Rental {
  rentalId: bigint;
  equipmentId: bigint;
  renterAddress: string;
  state: number;
  acceptanceDeadline: bigint;
  collectionDeadline: bigint;
  returnDeadline: bigint;
  inspectionDeadline: bigint;
  deductionResponseDeadline: bigint;
  proposedDeductionWei: bigint;
  disputeReason: number;
  escrowBalanceWei: bigint;
  ownerDepositAllocationWei: bigint;
  renterDepositAllocationWei: bigint;
}

export type RentalContractAction = Exclude<keyof typeof rentalActionLabels, "addItem">;
