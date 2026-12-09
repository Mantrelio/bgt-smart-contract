import { useState } from "react";
import type { FormEvent } from "react";
import { parseEquipmentListing } from "../utils/equipmentListing.ts";
import { addressesMatch } from "../utils/rentalRules.ts";
import type { RentalActionProps } from "./RentalActionProps.ts";
import { TransactionStatusPanel } from "./TransactionStatusPanel.tsx";

export function EquipmentListingForm({
  accountAddress,
  arbitratorAddress,
  areActionsDisabled,
  submitTransaction,
  transactionFeedback,
  isTransactionPending,
}: RentalActionProps) {
  const [input, setInput] = useState({
    description: "",
    rentalFee: "",
    deposit: "",
    rentalDuration: "",
  });
  const [validationError, setValidationError] = useState("");
  const isArbitrator = addressesMatch(accountAddress, arbitratorAddress);
  const isDisabled = areActionsDisabled || !accountAddress || isArbitrator;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isDisabled) return;

    try {
      const listingTerms = parseEquipmentListing(input);
      setValidationError("");
      void submitTransaction({ contractAction: "addItem", listingTerms });
    } catch (error) {
      setValidationError((error as Error).message);
    }
  }

  return (
    <form className="panel listing-form" onSubmit={handleSubmit}>
      <h3>Paskelbti įrangą</h3>
      <p className="hint">
        Savininku taps prijungta paskyra. Paskelbtų sąlygų pakeisti negalima.
        Skelbimas neperveda nuomos mokesčio ar užstato; mokamas tik tinklo
        mokestis.
      </p>

      <div className="listing-fields">
        {(
          [
            [
              "description",
              "Įrangos aprašas",
              "Pvz., fotoaparatas su objektyvu",
            ],
            ["rentalFee", "Nuomos mokestis (ETH)", "0.01"],
            ["deposit", "Užstatas (ETH)", "0.1"],
            ["rentalDuration", "Nuomos trukmė (sekundėmis)", "86400"],
          ] as const
        ).map(([field, label, placeholder]) => (
          <div
            className={`listing-field ${field === "description" ? "description-field" : ""}`}
            key={field}
          >
            <label htmlFor={`listing-${field}`}>{label}</label>
            <input
              id={`listing-${field}`}
              type="text"
              inputMode={
                field === "description"
                  ? "text"
                  : field === "rentalDuration"
                    ? "numeric"
                    : "decimal"
              }
              value={input[field]}
              placeholder={placeholder}
              disabled={isDisabled}
              aria-describedby="listing-help listing-error"
              onChange={(event) => {
                setInput({ ...input, [field]: event.target.value });
                setValidationError("");
              }}
            />
          </div>
        ))}
      </div>

      <p id="listing-help" className="hint">
        ETH sumoms naudokite tašką ir iki 18 skaitmenų po jo. Sumos ir trukmė
        turi būti didesnės už nulį; 86400 sekundžių = 24 valandos.
      </p>
      {validationError && (
        <p id="listing-error" className="error" role="alert">
          {validationError}
        </p>
      )}
      {!accountAddress && (
        <p className="hint">
          Prisijunkite prie MetaMask, kad galėtumėte paskelbti įrangą.
        </p>
      )}
      {isArbitrator && <p className="hint">Arbitras negali skelbti įrangos.</p>}
      <button type="submit" disabled={isDisabled}>
        Paskelbti įrangą
      </button>
      {transactionFeedback?.contractAction === "addItem" && (
        <TransactionStatusPanel
          transactionFeedback={transactionFeedback}
          isTransactionPending={isTransactionPending}
          inline
        />
      )}
    </form>
  );
}
