import { formatWeiAsEther } from "../utils/etherAndDateFormatting.ts";
import { rentalActionLabels } from "../constants/rental.ts";
import { canAccountWithdrawFunds } from "../utils/rentalRules.ts";
import type {
  RentalTransactionFeedback,
  SubmitRentalTransaction,
} from "../hooks/useRentalTransaction.ts";
import { Icon } from "./Icon.tsx";
import { TransactionStatusPanel } from "./TransactionStatusPanel.tsx";

interface WithdrawableFundsPanelProps {
  accountAddress?: string;
  withdrawableBalanceWei: bigint;
  areActionsDisabled: boolean;
  submitTransaction: SubmitRentalTransaction;
  transactionFeedback?: RentalTransactionFeedback;
  isTransactionPending: boolean;
}

export function WithdrawableFundsPanel({
  accountAddress,
  withdrawableBalanceWei,
  areActionsDisabled,
  submitTransaction,
  transactionFeedback,
  isTransactionPending,
}: WithdrawableFundsPanelProps) {
  return (
    <section id="funds" className="funds-layout" aria-label="Mano lėšos">
      <div className="panel balance-panel">
        <span className="equipment-symbol">
          <Icon name="wallet" />
        </span>
        <h2>Atsiimtinas likutis</h2>
        <p className="balance-amount">
          {accountAddress
            ? formatWeiAsEther(withdrawableBalanceWei)
            : "Prijunkite piniginę"}
        </p>
        <p className="hint">Jums jau priskirtos lėšos iš visų nuomų.</p>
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
        {transactionFeedback?.contractAction === "withdraw" && (
          <TransactionStatusPanel
            transactionFeedback={transactionFeedback}
            isTransactionPending={isTransactionPending}
            inline
          />
        )}
        <div className="balance-account">
          <span>Gavėjo paskyra</span>
          <p className="address">{accountAddress ?? "Neprisijungta"}</p>
        </div>
      </div>
      <div className="funds-explanation">
        <h2>Kaip veikia lėšos?</h2>
        <div>
          <Icon name="equipment" />
          <h3>Nuomos mokestis</h3>
          <p>
            Savininkui priskiriamas patvirtinus įrangos gavimą. Jį galima
            atsiimti nelaukiant nuomos pabaigos.
          </p>
        </div>
        <div>
          <Icon name="shield" />
          <h3>Grąžintinas užstatas</h3>
          <p>
            Laikomas sutartyje iki nuomos užbaigimo, tada paskirstomas pagal
            grąžinimo arba ginčo rezultatą.
          </p>
        </div>
        <div>
          <Icon name="wallet" />
          <h3>Atskiras atsiėmimas</h3>
          <p>
            Kiekvienas dalyvis pats atsiima savo bendrą likutį. Čia neįtrauktas
            dar laikomas užstatas ir piniginės ETH likutis. Tinklo mokestis
            mokamas atskirai.
          </p>
        </div>
      </div>
    </section>
  );
}
