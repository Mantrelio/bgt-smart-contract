import {
  rentalActionLabels,
  RentalState,
  rentalStateLabels,
  DisputeReason,
} from "../constants/rental.ts";
import {
  addressesMatch,
  getAvailableRentalActions,
  getCurrentRentalDeadline,
} from "../utils/rentalRules.ts";
import type { EquipmentItem, Rental } from "../types/rental.ts";
import {
  formatUnixTimestampAsDateTime,
  formatWeiAsEther,
} from "../utils/etherAndDateFormatting.ts";
import type { RentalActionProps } from "./RentalActionProps.ts";
import { DepositAmountForm } from "./DepositAmountForm.tsx";
import { Icon } from "./Icon.tsx";
import { TransactionStatusPanel } from "./TransactionStatusPanel.tsx";

const rentalStateExplanations = [
  "Savininkas turi patvirtinti rezervaciją iki termino. Abi šalys gali ją atšaukti. Nuo termino galima užbaigti pasibaigusią rezervaciją ir susigrąžinti visą mokėjimą.",
  "Nuomininkas turi patvirtinti įrangos gavimą iki termino. Abi šalys dar gali atšaukti rezervaciją; nuo termino galima užbaigti pasibaigusią rezervaciją.",
  "Nuomininkas turi pranešti apie grąžinimą iki termino. Nuo termino savininkas gali prisiskirti visą užstatą dėl vėlavimo.",
  "Savininkas turi patvirtinti grąžinimą arba pasiūlyti išskaitą iki patikros termino. Nuo termino bet kuri nuomos šalis gali užbaigti nuomą ir grąžinti visą užstatą nuomininkui.",
  "Nuomininkas turi priimti arba užginčyti išskaitą iki atsakymo termino. Nuo termino bet kuri nuomos šalis gali užbaigti nuomą pagal pasiūlytą išskaitą.",
  "Arbitras turi paskirstyti užstatą. Arbitro sprendimo termino nėra. Nuomos šalys laukia jo sprendimo.",
  "Nuoma užbaigta. Kiekvienas dalyvis atsiima jam priskirtas lėšas atskirai. Nuomos įrašas išlieka istorijoje.",
  "Rezervacija atšaukta. Visas rezervacijos mokėjimas priskirtas nuomininkui ir atsiimamas lėšų skiltyje.",
];

const progressLabels = [
  "Rezervacija",
  "Perdavimas",
  "Nuoma",
  "Grąžinimas",
  "Užbaigimas",
];

export function RentalCard({
  equipmentItem,
  rental,
  accountAddress,
  arbitratorAddress,
  estimatedChainTimestampSeconds,
  areActionsDisabled,
  submitTransaction,
  transactionFeedback,
  isTransactionPending,
}: RentalActionProps & { equipmentItem: EquipmentItem; rental: Rental }) {
  const availableActions = getAvailableRentalActions(
    equipmentItem,
    rental,
    accountAddress,
    arbitratorAddress,
    estimatedChainTimestampSeconds,
  );
  const deadline = getCurrentRentalDeadline(rental);
  const isFinished = rental.state >= RentalState.Completed;
  const isLate = deadline > 0n && estimatedChainTimestampSeconds >= deadline;
  const currentStep =
    rental.state <= RentalState.Active
      ? rental.state
      : rental.state < RentalState.Completed
        ? 3
        : 4;
  const role = addressesMatch(accountAddress, equipmentItem.ownerAddress)
    ? "Jūs – savininkas"
    : addressesMatch(accountAddress, rental.renterAddress)
      ? "Jūs – nuomininkas"
      : addressesMatch(accountAddress, arbitratorAddress)
        ? "Jūs – arbitras"
        : "";
  const deadlineEntries = [
    ["Rezervacijos patvirtinimas", rental.acceptanceDeadline],
    ["Įrangos atsiėmimas", rental.collectionDeadline],
    ["Įrangos grąžinimas", rental.returnDeadline],
    ["Grąžinimo patikra", rental.inspectionDeadline],
    ["Atsakymas į išskaitą", rental.deductionResponseDeadline],
  ] as const;

  return (
    <article className="card rental-card" id={`rental-${rental.rentalId}`}>
      <div className="card-heading">
        <div>
          <p className="card-kicker">
            NUOMA #{rental.rentalId.toString()}
            {role && ` · ${role}`}
          </p>
          <h3>{equipmentItem.description}</h3>
        </div>
        <span
          className={`badge ${rental.state === RentalState.Disputed ? "warning" : rental.state === RentalState.Completed ? "available" : "neutral"}`}
        >
          {rentalStateLabels[rental.state]}
        </span>
      </div>
      {rental.state !== RentalState.Cancelled && (
        <ol className="rental-progress" aria-label="Nuomos eiga">
          {progressLabels.map((label, index) => (
            <li
              key={label}
              className={
                index < currentStep || rental.state === RentalState.Completed
                  ? "done"
                  : index === currentStep
                    ? "current"
                    : ""
              }
              aria-current={index === currentStep ? "step" : undefined}
            >
              <span className="progress-marker">
                {index < currentStep ||
                rental.state === RentalState.Completed ? (
                  <Icon name="check" />
                ) : (
                  <span />
                )}
              </span>
              {label}
            </li>
          ))}
        </ol>
      )}
      <div className="next-step">
        <p className="eyebrow">{isFinished ? "REZULTATAS" : "KAS TOLIAU"}</p>
        <p>{rentalStateExplanations[rental.state]}</p>
      </div>
      {deadline > 0n && (
        <div className={`deadline ${isLate ? "overdue" : ""}`}>
          <Icon name="clock" />
          <div>
            <strong>
              {isLate ? "Terminas pasiektas" : "Dabartinis terminas"}
            </strong>
            <span>{formatUnixTimestampAsDateTime(deadline)}</span>
            <p className="hint">
              {isLate
                ? "Pagal apytikslį laiką jau galima atlikti termino veiksmą."
                : `Apytiksliai liko ${Math.ceil(Number(deadline - estimatedChainTimestampSeconds) / 60).toLocaleString("lt-LT")} min.`}{" "}
              Galutinį laiką tikrina sutartis.
            </p>
          </div>
        </div>
      )}
      <dl className="rental-amounts">
        <div>
          <dt>Nuomos mokestis</dt>
          <dd>{formatWeiAsEther(equipmentItem.rentalFeeWei)}</dd>
        </div>
        <div>
          <dt>Pradinis užstatas</dt>
          <dd>{formatWeiAsEther(equipmentItem.depositWei)}</dd>
        </div>
        <div>
          <dt>Dar laikoma sutartyje</dt>
          <dd>{formatWeiAsEther(rental.escrowBalanceWei)}</dd>
        </div>
      </dl>
      {(rental.state === RentalState.DeductionProposed ||
        rental.state === RentalState.Disputed) && (
        <p className="deduction-note">
          Siūloma išskaita:{" "}
          <strong>{formatWeiAsEther(rental.proposedDeductionWei)}</strong>
          {rental.disputeReason === DisputeReason.ProposedDeduction &&
            " · Nuomininkas užginčijo išskaitą."}
        </p>
      )}
      {rental.state === RentalState.Completed && (
        <dl className="settlement">
          <dt>Savininkui priskirta užstato</dt>
          <dd>{formatWeiAsEther(rental.ownerDepositAllocationWei)}</dd>
          <dt>Nuomininkui priskirta užstato</dt>
          <dd>{formatWeiAsEther(rental.renterDepositAllocationWei)}</dd>
          <dt>Savininkui priskirtas nuomos mokestis</dt>
          <dd>{formatWeiAsEther(equipmentItem.rentalFeeWei)}</dd>
        </dl>
      )}
      {rental.state === RentalState.Cancelled && (
        <p className="settlement">
          Nuomininkui priskirta grąžinti:{" "}
          <strong>
            {formatWeiAsEther(
              equipmentItem.rentalFeeWei + equipmentItem.depositWei,
            )}
          </strong>
          .
        </p>
      )}
      {isFinished && (
        <p className="hint">
          Čia rodomas lėšų paskirstymas. Bendrą dar neatsiimtą paskyros likutį
          rasite skiltyje <a href="#funds">Mano lėšos</a>.
        </p>
      )}
      <div className="actions rental-actions">
        {availableActions.map((contractAction) =>
          contractAction === "proposeDeduction" ||
          contractAction === "resolveDispute" ? (
            <DepositAmountForm
              key={contractAction}
              contractAction={contractAction}
              rentalId={rental.rentalId}
              depositWei={equipmentItem.depositWei}
              areActionsDisabled={areActionsDisabled}
              submitTransaction={submitTransaction}
            />
          ) : (
            <button
              key={contractAction}
              className={
                contractAction === "cancelReservation" ||
                contractAction === "disputeDeduction"
                  ? "secondary"
                  : ""
              }
              disabled={areActionsDisabled}
              onClick={() =>
                void submitTransaction({
                  contractAction,
                  rentalId: rental.rentalId,
                })
              }
            >
              {rentalActionLabels[contractAction]}
            </button>
          ),
        )}
      </div>
      {transactionFeedback?.rentalId === rental.rentalId && (
        <TransactionStatusPanel
          transactionFeedback={transactionFeedback}
          isTransactionPending={isTransactionPending}
          inline
        />
      )}
      {availableActions.length === 0 && !isFinished && (
        <p className="hint">
          {!accountAddress
            ? "Prijunkite piniginę, kad matytumėte savo veiksmus."
            : "Šiai paskyrai veiksmų šiuo metu nėra. Kito dalyvio veiksmas arba termino pabaiga nurodyta aukščiau."}
        </p>
      )}
      <details className="card-details">
        <summary>Dalyviai ir visi terminai</summary>
        <dl>
          <dt>Savininkas</dt>
          <dd className="address">{equipmentItem.ownerAddress}</dd>
          <dt>Nuomininkas</dt>
          <dd className="address">{rental.renterAddress}</dd>
          <dt>Arbitras</dt>
          <dd className="address">{arbitratorAddress}</dd>
          <dt>Siūloma išskaita</dt>
          <dd>{formatWeiAsEther(rental.proposedDeductionWei)}</dd>
          <dt>Ginčo priežastis</dt>
          <dd>
            {rental.disputeReason === DisputeReason.ProposedDeduction
              ? "Užginčyta siūloma išskaita"
              : "Nėra"}
          </dd>
          {deadlineEntries
            .filter(([, timestamp]) => timestamp > 0n)
            .map(([label, timestamp]) => (
              <div className="detail-row" key={label}>
                <dt>{label}</dt>
                <dd>{formatUnixTimestampAsDateTime(timestamp)}</dd>
              </div>
            ))}
        </dl>
      </details>
    </article>
  );
}
