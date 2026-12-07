import {
  rentalActionLabels,
  RentalState,
  rentalStateLabels,
  DisputeReason,
} from "../constants/rental.ts";
import {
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

const rentalStateExplanations = [
  "Savininkas patvirtina iki termino. Savininkas arba nuomininkas gali atšaukti, o nuo termino – užbaigti pasibaigusią rezervaciją; visas mokėjimas grąžintinas nuomininkui.",
  "Nuomininkas patvirtina įrangos gavimą iki termino. Abi šalys dar gali atšaukti; nuo termino galima užbaigti pasibaigusią rezervaciją.",
  "Nuomininkas praneša apie grąžinimą iki termino. Nuo termino savininkas gali prisiskirti visą užstatą dėl vėlavimo.",
  "Savininkas patvirtina grąžinimą arba siūlo išskaitą iki patikros termino. Nuo termino bet kuri nuomos šalis gali užbaigti nuomą ir grąžinti visą užstatą nuomininkui.",
  "Nuomininkas priima arba užginčija išskaitą iki atsakymo termino. Nuo termino bet kuri nuomos šalis gali užbaigti nuomą pagal pasiūlytą išskaitą.",
  "Tik arbitras gali paskirstyti užstatą. Arbitro sprendimo termino nėra.",
  "Nuoma užbaigta. Priskirtas lėšas kiekvienas dalyvis atsiima atskirai. Šis įrašas išlieka įrangą išnuomojus dar kartą.",
  "Rezervacija atšaukta. Visas rezervacijos mokėjimas priskirtas nuomininkui ir atsiimamas atskirai.",
];

export function RentalCard({
  equipmentItem,
  rental,
  accountAddress,
  arbitratorAddress,
  estimatedChainTimestampSeconds,
  areActionsDisabled,
  submitTransaction,
}: RentalActionProps & { equipmentItem: EquipmentItem; rental: Rental }) {
  const availableRentalActions = getAvailableRentalActions(
    equipmentItem,
    rental,
    accountAddress,
    arbitratorAddress,
    estimatedChainTimestampSeconds,
  );
  const currentRentalDeadline = getCurrentRentalDeadline(rental);
  const rentalDeadlineEntries = [
    ["Rezervacijos patvirtinimas", rental.acceptanceDeadline],
    ["Įrangos atsiėmimas", rental.collectionDeadline],
    ["Įrangos grąžinimas", rental.returnDeadline],
    ["Grąžinimo patikra", rental.inspectionDeadline],
    ["Atsakymas į išskaitą", rental.deductionResponseDeadline],
  ] as const;

  return (
    <article className="card" id={`rental-${rental.rentalId}`}>
      <div className="card-heading">
        <h3>
          Nuoma #{rental.rentalId.toString()} · {equipmentItem.description}
        </h3>

        <span className="badge">{rentalStateLabels[rental.state]}</span>
      </div>

      <dl>
        <dt>Savininkas</dt>
        <dd className="address">{equipmentItem.ownerAddress}</dd>

        <dt>Nuomininkas</dt>
        <dd className="address">{rental.renterAddress}</dd>

        <dt>Arbitras</dt>
        <dd className="address">{arbitratorAddress}</dd>

        <dt>Sutartyje laikoma šiai nuomai</dt>
        <dd>{formatWeiAsEther(rental.escrowBalanceWei)}</dd>

        <dt>Siūloma išskaita</dt>
        <dd>{formatWeiAsEther(rental.proposedDeductionWei)}</dd>

        <dt>Ginčo priežastis</dt>
        <dd>
          {rental.disputeReason === DisputeReason.ProposedDeduction
            ? "Užginčyta siūloma išskaita"
            : "Nėra"}
        </dd>

        {rentalDeadlineEntries
          .filter(
            ([, deadlineTimestampSeconds]) => deadlineTimestampSeconds > 0n,
          )
          .map(([deadlineLabel, deadlineTimestampSeconds]) => (
            <div className="detail-row" key={deadlineLabel}>
              <dt>{deadlineLabel}</dt>

              <dd>{formatUnixTimestampAsDateTime(deadlineTimestampSeconds)}</dd>
            </div>
          ))}
      </dl>

      {currentRentalDeadline > 0n && (
        <p className="deadline">
          Dabartinis terminas:{" "}
          {formatUnixTimestampAsDateTime(currentRentalDeadline)}.
          {estimatedChainTimestampSeconds < currentRentalDeadline
            ? ` Apytiksliai liko ${(currentRentalDeadline - estimatedChainTimestampSeconds).toString()} s.`
            : " Pagal numatomą laiką terminas pasiektas."}
        </p>
      )}

      <p>{rentalStateExplanations[rental.state]}</p>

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
        <p>
          Nuomininkui priskirta grąžinti:{" "}
          {formatWeiAsEther(
            equipmentItem.rentalFeeWei + equipmentItem.depositWei,
          )}
          .
        </p>
      )}

      {rental.state >= RentalState.Completed && (
        <p className="hint">
          Tai paskirstymo rezultatas. Ar lėšos jau atsiimtos, šiame įraše
          nenurodoma; paskyros lėšų skiltyje rodomas bendras dar atsiimtinas
          likutis.
        </p>
      )}

      <div className="actions">
        {availableRentalActions.map((contractAction) =>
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

      {availableRentalActions.length === 0 &&
        rental.state < RentalState.Completed && (
          <p className="hint">
            {!accountAddress
              ? "Prisijunkite, kad matytumėte savo veiksmus."
              : "Šiai paskyrai šioje būsenoje ir šiuo laiku veiksmų nėra. Patikrinkite dalyvių adresus ir aukščiau nurodytas sąlygas."}
          </p>
        )}
    </article>
  );
}
