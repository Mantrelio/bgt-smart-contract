import { rentalActionLabels } from "../constants/rental.ts";
import {
  addressesMatch,
  canAccountReserveEquipment,
} from "../utils/rentalRules.ts";
import type { EquipmentItem } from "../types/rental.ts";
import { formatWeiAsEther } from "../utils/etherAndDateFormatting.ts";
import type { RentalActionProps } from "./RentalActionProps.ts";
import { Icon } from "./Icon.tsx";
import { TransactionStatusPanel } from "./TransactionStatusPanel.tsx";

export function EquipmentCard({
  equipmentItem,
  canViewOngoingRental,
  accountAddress,
  arbitratorAddress,
  areActionsDisabled,
  submitTransaction,
  transactionFeedback,
  isTransactionPending,
}: RentalActionProps & {
  equipmentItem: EquipmentItem;
  canViewOngoingRental: boolean;
}) {
  const isEquipmentAvailable = equipmentItem.ongoingRentalId === 0n;
  const isOwner = addressesMatch(accountAddress, equipmentItem.ownerAddress);
  const canReserve = canAccountReserveEquipment(
    equipmentItem,
    accountAddress,
    arbitratorAddress,
  );
  const paymentWei = equipmentItem.rentalFeeWei + equipmentItem.depositWei;

  return (
    <article className="card equipment-card">
      <div className="card-heading">
        <span className="equipment-symbol">
          <Icon name="equipment" />
        </span>
        <span
          className={`badge ${isEquipmentAvailable ? "available" : "neutral"}`}
        >
          {isEquipmentAvailable ? "Laisva" : "Užimta"}
        </span>
      </div>
      <p className="card-kicker">
        ĮRANGA #{equipmentItem.equipmentId.toString()}
        {isOwner && " · JŪSŲ ĮRANGA"}
      </p>
      <h3>{equipmentItem.description}</h3>
      <p className="duration">
        <Icon name="clock" />
        {(Number(equipmentItem.rentalDurationSeconds) / 3600).toLocaleString(
          "lt-LT",
          { maximumFractionDigits: 2 },
        )}{" "}
        val. nuomos
      </p>
      <dl className="price-breakdown">
        <div>
          <dt>Nuomos mokestis</dt>
          <dd>{formatWeiAsEther(equipmentItem.rentalFeeWei)}</dd>
        </div>
        <div>
          <dt>Grąžintinas užstatas</dt>
          <dd>{formatWeiAsEther(equipmentItem.depositWei)}</dd>
        </div>
      </dl>
      <div className="reservation-total">
        <span>Iš viso rezervuojant</span>
        <strong>{formatWeiAsEther(paymentWei)}</strong>
      </div>
      <div className="equipment-actions">
        {isEquipmentAvailable ? (
          <>
            <button
              className="reserve-button"
              disabled={areActionsDisabled || !canReserve}
              onClick={() =>
                void submitTransaction({
                  contractAction: "reserve",
                  equipmentId: equipmentItem.equipmentId,
                  reservationPaymentWei: paymentWei,
                })
              }
            >
              {rentalActionLabels.reserve}
            </button>
            {!canReserve && (
              <p className="hint">
                {!accountAddress
                  ? "Prijunkite MetaMask, kad galėtumėte rezervuoti."
                  : isOwner
                    ? "Tai jūsų įranga. Ją gali rezervuoti kita paskyra."
                    : "Arbitras negali rezervuoti įrangos."}
              </p>
            )}
          </>
        ) : (
          <p className="occupied-note">
            Vyksta{" "}
            {canViewOngoingRental ? (
              <a href={`#rental-${equipmentItem.ongoingRentalId}`}>
                nuoma #{equipmentItem.ongoingRentalId.toString()}
              </a>
            ) : (
              <>nuoma #{equipmentItem.ongoingRentalId.toString()}</>
            )}
            . Įranga atsilaisvins ją užbaigus arba atšaukus.
          </p>
        )}
        {transactionFeedback?.equipmentId === equipmentItem.equipmentId && (
          <TransactionStatusPanel
            transactionFeedback={transactionFeedback}
            isTransactionPending={isTransactionPending}
            inline
          />
        )}
      </div>
      <details className="card-details">
        <summary>Savininkas ir sąlygos</summary>
        <dl>
          <dt>Savininkas</dt>
          <dd className="address">{equipmentItem.ownerAddress}</dd>
          <dt>Tiksli trukmė</dt>
          <dd>{equipmentItem.rentalDurationSeconds.toString()} s</dd>
        </dl>
        <p className="hint">
          Tinklo transakcijos mokestis į rezervacijos sumą neįtrauktas.
        </p>
      </details>
    </article>
  );
}
