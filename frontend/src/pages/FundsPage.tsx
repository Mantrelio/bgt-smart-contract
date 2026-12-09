import { PageHeading } from "../components/PageHeading.tsx";
import type { RentalActionProps } from "../components/RentalActionProps.ts";
import { WithdrawableFundsPanel } from "../components/WithdrawableFundsPanel.tsx";
import type { EquipmentRentalSnapshot } from "../lib/equipmentRentalContract.ts";

interface FundsPageProps {
  rentalSnapshot?: EquipmentRentalSnapshot;
  rentalActionProps: RentalActionProps;
}

export function FundsPage({ rentalSnapshot, rentalActionProps }: FundsPageProps) {
  return (
    <>
      <PageHeading
        eyebrow="JŪSŲ DARBO ERDVĖ"
        title="Jūsų lėšos. Jūsų kontrolė."
        description="Atsiimkite jums priskirtą nuomos mokestį ar grąžinamą užstatą į prijungtą piniginę."
      />
      {rentalSnapshot && (
        <WithdrawableFundsPanel
          {...rentalActionProps}
          withdrawableBalanceWei={rentalSnapshot.withdrawableBalanceWei}
        />
      )}
    </>
  );
}
