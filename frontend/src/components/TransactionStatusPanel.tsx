import type { RentalTransactionFeedback } from "../hooks/useRentalTransaction.ts";

interface TransactionStatusPanelProps {
  transactionFeedback?: RentalTransactionFeedback;
  isTransactionPending: boolean;
}

export function TransactionStatusPanel({
  transactionFeedback,
  isTransactionPending,
}: TransactionStatusPanelProps) {
  return (
    <section
      className={`feedback panel${transactionFeedback?.hasFailed ? " error" : ""}`}
      aria-live="polite"
      aria-atomic="true"
      aria-label="Transakcijos rezultatas"
    >
      <p>
        {transactionFeedback?.message ??
          (isTransactionPending
            ? "Ankstesnės paskyros transakcija dar apdorojama. Palaukite prieš pateikdami kitą."
            : "Pasirinkite veiksmą prie įrangos, nuomos arba savo lėšų.")}
      </p>

      {transactionFeedback?.transactionHash && (
        <p className="address">
          Transakcijos identifikatorius: {transactionFeedback.transactionHash}
        </p>
      )}

      {isTransactionPending && (
        <p>Kol veiksmas apdorojamas, naujos transakcijos neleidžiamos.</p>
      )}
    </section>
  );
}
