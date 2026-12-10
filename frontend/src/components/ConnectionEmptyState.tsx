import type { WalletConnectionState } from "../hooks/useWalletConnection.ts";
import { Icon } from "./Icon.tsx";

interface ConnectionEmptyStateProps {
  walletConnection: WalletConnectionState;
  isWalletExtensionAvailable: boolean;
  isRefreshingRentalData: boolean;
  contractReadErrorMessage: string;
  connectWallet: () => Promise<void>;
}

export function ConnectionEmptyState({
  walletConnection,
  isWalletExtensionAvailable,
  isRefreshingRentalData,
  contractReadErrorMessage,
  connectWallet,
}: ConnectionEmptyStateProps) {
  return (
    <div className="empty-state connection-empty">
      <Icon name="wallet" />
      <h2>
        {walletConnection.isConnecting || isRefreshingRentalData
          ? "Ruošiama jūsų darbo erdvė…"
          : "Pradėkite nuo piniginės"}
      </h2>
      <p>
        {contractReadErrorMessage
          ? "Nepavyko įkelti sutarties duomenų. Patikrinkite ryšio informaciją aukščiau ir bandykite dar kartą."
          : "Įrangos ir nuomų duomenims reikalinga MetaMask piniginė sutarties konfigūracijoje nurodytame tinkle."}
      </p>
      {isWalletExtensionAvailable && !walletConnection.accountAddress && (
        <button
          disabled={walletConnection.isConnecting}
          onClick={() => void connectWallet()}
        >
          Prijungti MetaMask
        </button>
      )}
    </div>
  );
}
