import { FilterGroup } from "../components/FilterGroup.tsx";
import { Icon } from "../components/Icon.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { RentalCard } from "../components/RentalCard.tsx";
import type { RentalActionProps } from "../components/RentalActionProps.ts";
import { RentalState } from "../constants/rental.ts";
import type { EquipmentRentalSnapshot } from "../lib/equipmentRentalContract.ts";
import type { Rental } from "../types/rental.ts";

interface RentalsPageProps {
  rentalSnapshot?: EquipmentRentalSnapshot;
  rentals: Rental[];
  rentalActionProps: RentalActionProps;
  walletSessionId: number;
  rentalFilter: string;
  setRentalFilter: (filter: string) => void;
}

export function RentalsPage({
  rentalSnapshot,
  rentals,
  rentalActionProps,
  walletSessionId,
  rentalFilter,
  setRentalFilter,
}: RentalsPageProps) {
  const equipmentItems = rentalSnapshot?.equipmentItems ?? [];
  const filteredRentals = [...rentals]
    .reverse()
    .filter((rental) =>
      rentalFilter === "active"
        ? rental.state < RentalState.Completed
        : rentalFilter === "history"
          ? rental.state >= RentalState.Completed
          : true,
    );

  return (
    <>
      <PageHeading
        eyebrow="JŪSŲ DARBO ERDVĖ"
        title="Kiekvienas etapas aiškus."
        description="Sekite nuomos eigą, terminus ir užstato grąžinimą. Ankstesnės nuomos lieka istorijoje."
      />
      {rentalSnapshot && (
        <section id="rentals" aria-label="Nuomos ir istorija">
          <div className="section-toolbar">
            <h2>
              Nuomų sąrašas{" "}
              <span className="item-count">{filteredRentals.length}</span>
            </h2>
            <FilterGroup
              label="Filtruoti nuomas"
              options={[
                ["all", "Visos"],
                ["active", "Vykstančios"],
                ["history", "Istorija"],
              ]}
              value={rentalFilter}
              onChange={setRentalFilter}
            />
          </div>
          <div className="rental-list">
            {filteredRentals.map((rental) => (
              <RentalCard
                key={`${walletSessionId}-${rental.rentalId}`}
                rental={rental}
                equipmentItem={equipmentItems.find(
                  (item) => item.equipmentId === rental.equipmentId,
                )!}
                {...rentalActionProps}
              />
            ))}
          </div>
          {filteredRentals.length === 0 && (
            <div className="empty-state">
              <Icon name="rentals" />
              <h3>
                {rentalFilter === "all"
                  ? "Jūsų kita nuoma prasideda čia"
                  : "Šiame sąraše nuomų nėra"}
              </h3>
              <p>
                Rezervuokite laisvą įrangą arba pasirinkite kitą filtrą.
              </p>
              <a className="text-link" href="#equipment">
                Peržiūrėti įrangą
              </a>
            </div>
          )}
        </section>
      )}
    </>
  );
}
