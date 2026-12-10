import { useState } from "react";
import type { RentalTransactionFeedback } from "../hooks/useRentalTransaction.ts";
import { getSupportedNetwork } from "../constants/networks.ts";

interface TransactionStatusPanelProps {
  transactionFeedback?: RentalTransactionFeedback;
  isTransactionPending: boolean;
  inline?: boolean;
}

export function TransactionStatusPanel({
  transactionFeedback,
  isTransactionPending,
  inline = false,
}: TransactionStatusPanelProps) {
  const [dismissedFeedback, setDismissedFeedback] =
    useState<RentalTransactionFeedback>();
  const explorerUrl = getSupportedNetwork(transactionFeedback?.chainId)?.explorerUrl;
  if (!transactionFeedback && !isTransactionPending) return null;
  if (
    !inline &&
    !isTransactionPending &&
    transactionFeedback === dismissedFeedback
  )
    return null;

  return (
    <section
      className={`feedback ${inline ? "inline-feedback" : "transaction-toast"}${transactionFeedback?.hasFailed ? " error" : ""}`}
      aria-live={inline ? "off" : "polite"}
      aria-atomic="true"
      aria-label="Transakcijos rezultatas"
    >
      {!inline && !isTransactionPending && (
        <button
          className="toast-dismiss"
          aria-label="Uždaryti transakcijos pranešimą"
          onClick={() => setDismissedFeedback(transactionFeedback)}
        >
          ×
        </button>
      )}
      <strong>
        {transactionFeedback?.hasFailed
          ? "Veiksmas nepavyko"
          : isTransactionPending
            ? "Transakcija vykdoma"
            : "Veiksmas atliktas"}
      </strong>
      <p>
        {transactionFeedback?.message ??
          (isTransactionPending
            ? "Ankstesnės paskyros transakcija dar apdorojama. Palaukite prieš pateikdami kitą."
            : "Pasirinkite veiksmą prie įrangos, nuomos arba savo lėšų.")}
      </p>

      {!inline && transactionFeedback?.transactionHash && (
        <details>
          <summary>Transakcijos identifikatorius</summary>
          <p className="address">{transactionFeedback.transactionHash}</p>
          {explorerUrl && (
            <a
              href={`${explorerUrl}/tx/${transactionFeedback.transactionHash}`}
              target="_blank"
              rel="noreferrer"
            >
              Peržiūrėti Etherscan
            </a>
          )}
        </details>
      )}

      {isTransactionPending && (
        <p>Kol veiksmas apdorojamas, naujos transakcijos neleidžiamos.</p>
      )}
    </section>
  );
}
