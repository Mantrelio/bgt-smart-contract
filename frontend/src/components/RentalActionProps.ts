import type { SubmitRentalTransaction } from "../hooks/useRentalTransaction.ts";

export interface RentalActionProps {
  accountAddress?: string;
  arbitratorAddress: string;
  estimatedChainTimestampSeconds: bigint;
  areActionsDisabled: boolean;
  submitTransaction: SubmitRentalTransaction;
}
