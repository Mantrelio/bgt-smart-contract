import { rentalActionLabels } from "../constants/rental.ts";
import { canAccountReserveEquipment } from "../utils/rentalRules.ts";
import type { EquipmentItem } from "../types/rental.ts";
import { formatWeiAsEther } from "../utils/etherAndDateFormatting.ts";
import type { RentalActionProps } from "./RentalActionProps.ts";

export function EquipmentCard({
  equipmentItem,
  accountAddress,
  arbitratorAddress,
  areActionsDisabled,
  submitTransaction,
}: RentalActionProps & { equipmentItem: EquipmentItem }) {
  const isEquipmentAvailable = equipmentItem.ongoingRentalId === 0n;
  const canConnectedAccountReserve = canAccountReserveEquipment(
    equipmentItem,
    accountAddress,
    arbitratorAddress,
  );

  return (
    <article className="card">
      <div className="card-heading">
        <h3>{equipmentItem.description}</h3>

        <span className="badge">
          {isEquipmentAvailable ? "Laisva" : "Užimta"}
        </span>
      </div>

      <p>Įranga #{equipmentItem.equipmentId.toString()}</p>

      <dl>
        <dt>Savininkas</dt>
        <dd className="address">{equipmentItem.ownerAddress}</dd>

        <dt>Nuomos mokestis</dt>
        <dd>{formatWeiAsEther(equipmentItem.rentalFeeWei)}</dd>

        <dt>Grąžintinas užstatas</dt>
        <dd>{formatWeiAsEther(equipmentItem.depositWei)}</dd>

        <dt>Iš viso rezervuojant</dt>
        <dd>
          <strong>
            {formatWeiAsEther(
              equipmentItem.rentalFeeWei + equipmentItem.depositWei,
            )}
          </strong>
        </dd>

        <dt>Nuomos trukmė</dt>
        <dd>
          {equipmentItem.rentalDurationSeconds.toString()} s (
          {(Number(equipmentItem.rentalDurationSeconds) / 3600).toLocaleString(
            "lt-LT",
          )}{" "}
          val.)
        </dd>
      </dl>

      {isEquipmentAvailable ? (
        <>
          <button
            disabled={areActionsDisabled || !canConnectedAccountReserve}
            onClick={() =>
              void submitTransaction({
                contractAction: "reserve",
                equipmentId: equipmentItem.equipmentId,
                reservationPaymentWei:
                  equipmentItem.rentalFeeWei + equipmentItem.depositWei,
              })
            }
          >
            {rentalActionLabels.reserve}{" "}
            {formatWeiAsEther(
              equipmentItem.rentalFeeWei + equipmentItem.depositWei,
            )}
          </button>
          {!canConnectedAccountReserve && (
            <p className="hint">
              {!accountAddress
                ? "Prisijunkite prie MetaMask, kad galėtumėte rezervuoti."
                : "Rezervuoti gali paskyra, kuri nėra šios įrangos savininkas arba arbitras."}
            </p>
          )}
        </>
      ) : (
        <p>
          Vyksta{" "}
          <a href={`#rental-${equipmentItem.ongoingRentalId}`}>
            nuoma #{equipmentItem.ongoingRentalId.toString()}
          </a>
          . Įranga atsilaisvins ją užbaigus arba atšaukus.
        </p>
      )}

      <p className="hint">
        Rezervacijos mokėjimas neapima tinklo transakcijos mokesčio.
      </p>
    </article>
  );
}
