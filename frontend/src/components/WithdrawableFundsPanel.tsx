import { formatWeiAsEther } from "../utils/etherAndDateFormatting.ts";
import { rentalActionLabels } from "../constants/rental.ts";
import { canAccountWithdrawFunds } from "../utils/rentalRules.ts";
import type { SubmitRentalTransaction } from "../hooks/useRentalTransaction.ts";

interface WithdrawableFundsPanelProps {
  accountAddress?: string;
  withdrawableBalanceWei: bigint;
  areActionsDisabled: boolean;
  submitTransaction: SubmitRentalTransaction;
}

export function WithdrawableFundsPanel({
  accountAddress,
  withdrawableBalanceWei,
  areActionsDisabled,
  submitTransaction,
}: WithdrawableFundsPanelProps) {
  return (
    <section id="funds" className="panel">
      <h2>Mano lėšos</h2>

      <p>
        Atsiimtinas likutis:{" "}
        <strong>
          {accountAddress
            ? formatWeiAsEther(withdrawableBalanceWei)
            : "Prisijunkite prie piniginės"}
        </strong>
      </p>

      <p className="hint">
        Tai sutartyje jums jau priskirtos lėšos iš visų nuomų. Sutartyje dar
        laikomas užstatas ir piniginės ETH likutis į šią sumą neįtraukti.
      </p>

      <button
        disabled={
          areActionsDisabled ||
          !canAccountWithdrawFunds(accountAddress, withdrawableBalanceWei)
        }
        onClick={() => void submitTransaction({ contractAction: "withdraw" })}
      >
        {rentalActionLabels.withdraw}
      </button>

      {accountAddress && withdrawableBalanceWei === 0n && (
        <p className="hint">Ši paskyra neturi atsiimtinų lėšų.</p>
      )}
    </section>
  );
}
