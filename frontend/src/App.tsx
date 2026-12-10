import { useEffect, useState } from "react";
import { ConnectionEmptyState } from "./components/ConnectionEmptyState.tsx";
import { Sidebar } from "./components/layout/Sidebar.tsx";
import { WorkspaceHeader } from "./components/layout/WorkspaceHeader.tsx";
import { WorkspaceFooter } from "./components/layout/WorkspaceFooter.tsx";
import { TransactionStatusPanel } from "./components/TransactionStatusPanel.tsx";
import { WalletConnectionPanel } from "./components/WalletConnectionPanel.tsx";
import { getCurrentPage } from "./constants/navigation.ts";
import { RentalState } from "./constants/rental.ts";
import { useEquipmentRentalData } from "./hooks/useEquipmentRentalData.ts";
import { useRentalTransaction } from "./hooks/useRentalTransaction.ts";
import { useWalletConnection } from "./hooks/useWalletConnection.ts";
import { useContractDeployment } from "./hooks/useContractDeployment.ts";
import { EquipmentPage } from "./pages/EquipmentPage.tsx";
import { FundsPage } from "./pages/FundsPage.tsx";
import { RentalsPage } from "./pages/RentalsPage.tsx";
import { getRentalsForAccount } from "./utils/rentalRules.ts";

export function App() {
  const { deploymentConfiguration, deploymentErrorMessage, reloadDeployment } =
    useContractDeployment();
  const [currentHash, setCurrentHash] = useState(window.location.hash);
  const currentPage = getCurrentPage(currentHash);
  const [equipmentFilter, setEquipmentFilter] = useState("all");
  const [rentalFilter, setRentalFilter] = useState("all");
  const [isListingOpen, setIsListingOpen] = useState(false);
  const {
    walletConnection,
    walletProvider,
    walletSessionIdRef,
    connectWallet,
  } = useWalletConnection(deploymentConfiguration);
  const {
    walletRentalData,
    contractReadErrorMessage: rentalReadErrorMessage,
    isRefreshingRentalData,
    estimatedChainTimestampSeconds,
    refreshRentalData: refreshSnapshot,
  } = useEquipmentRentalData(
    walletConnection,
    walletSessionIdRef,
    deploymentConfiguration,
  );
  const contractReadErrorMessage = deploymentErrorMessage || rentalReadErrorMessage;
  const refreshRentalData = deploymentConfiguration
    ? refreshSnapshot
    : reloadDeployment;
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
    transactionFeedback,
    isTransactionPending,
  };
  const accountRentals = getRentalsForAccount(
    rentalSnapshot?.rentals ?? [],
    rentalSnapshot?.equipmentItems ?? [],
    walletConnection.accountAddress,
    rentalSnapshot?.arbitratorAddress ?? "",
  );
  const activeCount = accountRentals.filter(
    (rental) => rental.state < RentalState.Completed,
  ).length;

  useEffect(() => {
    const handleNavigation = () => {
      if (window.location.hash === "#workspace") return;
      setCurrentHash(window.location.hash);
      // Linked rentals must remain visible even when the history filter was selected.
      if (window.location.hash.startsWith("#rental-")) setRentalFilter("all");
    };
    window.addEventListener("hashchange", handleNavigation);
    return () => window.removeEventListener("hashchange", handleNavigation);
  }, []);

  useEffect(() => {
    if (currentHash.startsWith("#rental-")) {
      document
        .getElementById(currentHash.slice(1))
        ?.scrollIntoView({ block: "start" });
    }
  }, [currentHash, !!rentalSnapshot]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace">
        Pereiti prie turinio
      </a>
      <Sidebar
        currentPage={currentPage}
        activeCount={activeCount}
        chainId={deploymentConfiguration?.chainId}
      />
      <div className="workspace">
        <WorkspaceHeader
          currentPage={currentPage}
          walletConnection={walletConnection}
          isWalletExtensionAvailable={!!walletProvider}
          isTransactionPending={isTransactionPending}
          connectWallet={connectWallet}
        />
        <main id="workspace" tabIndex={-1}>
          <WalletConnectionPanel
            walletConnection={walletConnection}
            isWalletExtensionAvailable={!!walletProvider}
            deploymentConfiguration={deploymentConfiguration}
            rentalSnapshot={rentalSnapshot}
            isTransactionPending={isTransactionPending}
            isRefreshingRentalData={isRefreshingRentalData}
            contractReadErrorMessage={contractReadErrorMessage}
            connectWallet={connectWallet}
            refreshRentalData={refreshRentalData}
          />

          {currentPage === "equipment" && (
            <EquipmentPage
              rentalSnapshot={rentalSnapshot}
              accountRentals={accountRentals}
              rentalActionProps={rentalActionProps}
              walletSessionId={walletConnection.sessionId}
              activeCount={activeCount}
              equipmentFilter={equipmentFilter}
              setEquipmentFilter={setEquipmentFilter}
              isListingOpen={isListingOpen}
              setIsListingOpen={setIsListingOpen}
            />
          )}
          {currentPage === "rentals" && (
            <RentalsPage
              rentalSnapshot={rentalSnapshot}
              rentals={accountRentals}
              rentalActionProps={rentalActionProps}
              walletSessionId={walletConnection.sessionId}
              rentalFilter={rentalFilter}
              setRentalFilter={setRentalFilter}
            />
          )}
          {currentPage === "funds" && (
            <FundsPage
              rentalSnapshot={rentalSnapshot}
              rentalActionProps={rentalActionProps}
            />
          )}
          {!rentalSnapshot && (
            <ConnectionEmptyState
              walletConnection={walletConnection}
              isWalletExtensionAvailable={!!walletProvider}
              isRefreshingRentalData={isRefreshingRentalData}
              contractReadErrorMessage={contractReadErrorMessage}
              connectWallet={connectWallet}
            />
          )}
          <WorkspaceFooter blockNumber={rentalSnapshot?.blockNumber} />
        </main>
      </div>
      <TransactionStatusPanel
        transactionFeedback={transactionFeedback}
        isTransactionPending={isTransactionPending}
      />
    </div>
  );
}
