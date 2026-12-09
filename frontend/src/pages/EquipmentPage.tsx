import { EquipmentCard } from "../components/EquipmentCard.tsx";
import { EquipmentListingForm } from "../components/EquipmentListingForm.tsx";
import { FilterGroup } from "../components/FilterGroup.tsx";
import { Icon } from "../components/Icon.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import type { RentalActionProps } from "../components/RentalActionProps.ts";
import type { EquipmentRentalSnapshot } from "../lib/equipmentRentalContract.ts";
import type { Rental } from "../types/rental.ts";
import { addressesMatch } from "../utils/rentalRules.ts";

interface EquipmentPageProps {
  rentalSnapshot?: EquipmentRentalSnapshot;
  accountRentals: Rental[];
  rentalActionProps: RentalActionProps;
  walletSessionId: number;
  activeCount: number;
  equipmentFilter: string;
  setEquipmentFilter: (filter: string) => void;
  isListingOpen: boolean;
  setIsListingOpen: (isOpen: boolean) => void;
}

export function EquipmentPage({
  rentalSnapshot,
  accountRentals,
  rentalActionProps,
  walletSessionId,
  activeCount,
  equipmentFilter,
  setEquipmentFilter,
  isListingOpen,
  setIsListingOpen,
}: EquipmentPageProps) {
  const equipmentItems = rentalSnapshot?.equipmentItems ?? [];
  const availableCount = equipmentItems.filter(
    (item) => item.ongoingRentalId === 0n,
  ).length;
  const filteredEquipment = equipmentItems.filter((item) =>
    equipmentFilter === "available"
      ? item.ongoingRentalId === 0n
      : equipmentFilter === "mine"
        ? addressesMatch(rentalActionProps.accountAddress, item.ownerAddress)
        : true,
  );

  return (
    <>
      <PageHeading
        eyebrow="MAŽIAU RŪPESČIŲ, DAUGIAU GALIMYBIŲ"
        title={
          <>
            Gera įranga.
            <br />
            <span>Paprasta nuoma.</span>
          </>
        }
        description="Išsirinkite įrangą, rezervuokite ir susitarkite dėl perdavimo. Mokėjimas ir užstatas – vienoje vietoje."
      >
        {rentalSnapshot && (
          <button
            className="listing-toggle"
            aria-expanded={isListingOpen}
            aria-controls="listing-panel"
            onClick={() => setIsListingOpen(!isListingOpen)}
          >
            <Icon name="plus" />
            {isListingOpen ? "Uždaryti formą" : "Paskelbti įrangą"}
          </button>
        )}
      </PageHeading>
      {rentalSnapshot && (
        <section id="equipment" aria-label="Įrangos katalogas">
          <div className="stats-row">
            <div>
              <span>Visa įranga</span>
              <strong>
                {equipmentItems.length}
                <Icon name="equipment" />
              </strong>
            </div>
            <div>
              <span>Galima rezervuoti</span>
              <strong>
                {availableCount}
                <span className="stat-note">laisva</span>
              </strong>
            </div>
            <div>
              <span>Vykstančios nuomos</span>
              <strong>
                {activeCount}
                <a href="#rentals">Peržiūrėti</a>
              </strong>
            </div>
          </div>
          <div id="listing-panel" hidden={!isListingOpen}>
            <EquipmentListingForm
              key={walletSessionId}
              {...rentalActionProps}
            />
          </div>
          <div className="section-toolbar">
            <h2>
              Įrangos katalogas{" "}
              <span className="item-count">{filteredEquipment.length}</span>
            </h2>
            <FilterGroup
              label="Filtruoti įrangą"
              options={[
                ["all", "Visa įranga"],
                ["available", "Laisva"],
                ["mine", "Mano įranga"],
              ]}
              value={equipmentFilter}
              onChange={setEquipmentFilter}
            />
          </div>
          <div className="equipment-grid">
            {filteredEquipment.map((equipmentItem) => (
              <EquipmentCard
                key={equipmentItem.equipmentId.toString()}
                equipmentItem={equipmentItem}
                canViewOngoingRental={accountRentals.some(
                  (rental) => rental.rentalId === equipmentItem.ongoingRentalId,
                )}
                {...rentalActionProps}
              />
            ))}
          </div>
          {filteredEquipment.length === 0 && (
            <div className="empty-state">
              <Icon name="equipment" />
              <h3>
                {equipmentFilter === "mine"
                  ? "Jūsų įrangos čia dar nėra"
                  : "Šiame sąraše įrangos nėra"}
              </h3>
              <p>
                {equipmentFilter === "mine" &&
                !rentalActionProps.accountAddress
                  ? "Prijunkite piniginę, kad matytumėte savo paskelbtą įrangą."
                  : "Pasirinkite kitą filtrą arba paskelbkite savo įrangą."}
              </p>
            </div>
          )}
          <p className="section-note">
            <Icon name="shield" />
            Užstatas laikomas sutartyje iki nuomos užbaigimo. Ginčus
            sprendžia paskirtas arbitras.
          </p>
        </section>
      )}
    </>
  );
}
