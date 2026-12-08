import { EquipmentCard } from "./components/EquipmentCard.tsx";
import { EquipmentListingForm } from "./components/EquipmentListingForm.tsx";
import { WithdrawableFundsPanel } from "./components/WithdrawableFundsPanel.tsx";
import { RentalCard } from "./components/RentalCard.tsx";
import { TransactionStatusPanel } from "./components/TransactionStatusPanel.tsx";
import { WalletConnectionPanel } from "./components/WalletConnectionPanel.tsx";
import { useEquipmentRentalData } from "./hooks/useEquipmentRentalData.ts";
import { useRentalTransaction } from "./hooks/useRentalTransaction.ts";
import { useWalletConnection } from "./hooks/useWalletConnection.ts";

export function App() {
  const {
    walletConnection,
    walletProvider,
    walletSessionIdRef,
    connectWallet,
  } = useWalletConnection();

  const {
    walletRentalData,
    contractReadErrorMessage,
    isRefreshingRentalData,
    estimatedChainTimestampSeconds,
    refreshRentalData,
  } = useEquipmentRentalData(walletConnection, walletSessionIdRef);

  const { isTransactionPending, transactionFeedback, submitTransaction } =
    useRentalTransaction({
      walletConnection,
      walletProvider,
      walletSessionIdRef,
      walletRentalData,
      contractReadErrorMessage,
      onTransactionConfirmed: refreshRentalData,
    });

  const rentalSnapshot = walletRentalData?.rentalSnapshot;

  const areActionsDisabled =
    isTransactionPending ||
    !!contractReadErrorMessage ||
    !walletRentalData ||
    walletConnection.isConnecting;

  const rentalActionProps = {
    accountAddress: walletConnection.accountAddress,
    arbitratorAddress: rentalSnapshot?.arbitratorAddress ?? "",
    estimatedChainTimestampSeconds,
    areActionsDisabled,
    submitTransaction,
  };

  return (
    <main>
      <header>
        <p className="eyebrow">Vietinis Ethereum tinklas</p>

        <h1>Įrangos nuoma su užstatu</h1>

        <p>
          Rezervuokite įrangą, patvirtinkite perdavimą ir valdykite užstato
          grąžinimą.
        </p>

        <nav aria-label="Puslapio skiltys">
          <a href="#equipment">Įranga</a>
          <a href="#rentals">Nuomos ir istorija</a>
          <a href="#funds">Mano lėšos</a>
        </nav>
      </header>

      <WalletConnectionPanel
        walletConnection={walletConnection}
        isWalletExtensionAvailable={!!walletProvider}
        contractAddress={
          walletRentalData?.deploymentConfiguration.contractAddress
        }
        rentalSnapshot={rentalSnapshot}
        isTransactionPending={isTransactionPending}
        isRefreshingRentalData={isRefreshingRentalData}
        contractReadErrorMessage={contractReadErrorMessage}
        connectWallet={connectWallet}
        refreshRentalData={refreshRentalData}
      />

      <TransactionStatusPanel
        transactionFeedback={transactionFeedback}
        isTransactionPending={isTransactionPending}
      />

      {rentalSnapshot && (
        <>
          <WithdrawableFundsPanel
            accountAddress={walletConnection.accountAddress}
            withdrawableBalanceWei={rentalSnapshot.withdrawableBalanceWei}
            areActionsDisabled={areActionsDisabled}
            submitTransaction={submitTransaction}
          />

          <section id="equipment">
            <h2>Įranga</h2>

            <EquipmentListingForm
              key={walletConnection.sessionId}
              {...rentalActionProps}
            />

            <div className="grid">
              {rentalSnapshot.equipmentItems.map((equipmentItem) => (
                <EquipmentCard
                  key={equipmentItem.equipmentId.toString()}
                  equipmentItem={equipmentItem}
                  {...rentalActionProps}
                />
              ))}

              {rentalSnapshot.equipmentItems.length === 0 && (
                <p>
                  Įrangos įrašų nėra. Prisijunkite ir paskelbkite savo įrangą.
                </p>
              )}
            </div>
          </section>

          <section id="rentals">
            <h2>Nuomos ir istorija</h2>

            <div className="grid">
              {[...rentalSnapshot.rentals].reverse().map((rental) => (
                <RentalCard
                  key={`${walletConnection.sessionId}-${rental.rentalId}`}
                  rental={rental}
                  equipmentItem={rentalSnapshot.equipmentItems.find(
                    (equipmentItem) =>
                      equipmentItem.equipmentId === rental.equipmentId,
                  )!}
                  {...rentalActionProps}
                />
              ))}

              {rentalSnapshot.rentals.length === 0 && (
                <p>Nuomų dar nėra. Pirmiausia rezervuokite laisvą įrangą.</p>
              )}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
