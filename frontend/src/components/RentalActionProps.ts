import type {
  RentalTransactionFeedback,
  SubmitRentalTransaction,
} from "../hooks/useRentalTransaction.ts";

export interface RentalActionProps {
  accountAddress?: string;
  arbitratorAddress: string;
  estimatedChainTimestampSeconds: bigint;
  areActionsDisabled: boolean;
  submitTransaction: SubmitRentalTransaction;
  transactionFeedback?: RentalTransactionFeedback;
  isTransactionPending: boolean;
}
