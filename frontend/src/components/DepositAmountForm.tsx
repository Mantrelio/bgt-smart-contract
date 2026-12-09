import { useState } from "react";
import type { FormEvent } from "react";
import { rentalActionLabels } from "../constants/rental.ts";
import { parseDepositAllocationWei } from "../utils/rentalRules.ts";
import { formatWeiAsEther } from "../utils/etherAndDateFormatting.ts";
import type { SubmitRentalTransaction } from "../hooks/useRentalTransaction.ts";

interface DepositAmountFormProps {
  contractAction: "proposeDeduction" | "resolveDispute";
  rentalId: bigint;
  depositWei: bigint;
  areActionsDisabled: boolean;
  submitTransaction: SubmitRentalTransaction;
}

export function DepositAmountForm({
  contractAction,
  rentalId,
  depositWei,
  areActionsDisabled,
  submitTransaction,
}: DepositAmountFormProps) {
  const [etherAmountInput, setEtherAmountInput] = useState("");
  const [amountValidationError, setAmountValidationError] = useState("");

  const isDeductionProposal = contractAction === "proposeDeduction";
  const depositAmountInputId = `${contractAction}-${rentalId}`;

  function handleDepositAmountSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (areActionsDisabled) return;

    try {
      const depositAllocationWei = parseDepositAllocationWei(
        etherAmountInput,
        depositWei,
        isDeductionProposal,
      );

      setAmountValidationError("");
      void submitTransaction({
        contractAction,
        rentalId,
        depositAllocationWei,
      });
    } catch (validationError) {
      setAmountValidationError((validationError as Error).message);
    }
  }

  return (
    <form className="amount-form" onSubmit={handleDepositAmountSubmit}>
      <label htmlFor={depositAmountInputId}>
        {isDeductionProposal
          ? "Siūloma išskaita (ETH)"
          : "Užstato dalis savininkui (ETH)"}
      </label>

      <input
        id={depositAmountInputId}
        type="text"
        inputMode="decimal"
        value={etherAmountInput}
        placeholder="0.01"
        disabled={areActionsDisabled}
        aria-invalid={!!amountValidationError}
        aria-describedby={`${depositAmountInputId}-help ${depositAmountInputId}-error`}
        onChange={(event) => {
          setEtherAmountInput(event.target.value);
          setAmountValidationError("");
        }}
      />

      <p id={`${depositAmountInputId}-help`} className="hint">
        {isDeductionProposal ? "Daugiau nei 0" : "Nuo 0"}, iki{" "}
        {formatWeiAsEther(depositWei)}. Naudokite tašką.
        {!isDeductionProposal && " Likusi užstato dalis skiriama nuomininkui."}
      </p>

      {amountValidationError && (
        <p id={`${depositAmountInputId}-error`} className="error" role="alert">
          {amountValidationError}
        </p>
      )}

      <button disabled={areActionsDisabled} type="submit">
        {rentalActionLabels[contractAction]}
      </button>
    </form>
  );
}
