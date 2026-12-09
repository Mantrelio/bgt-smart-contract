import type { EquipmentRentalSnapshot } from "../lib/equipmentRentalContract.ts";
import { formatUnixTimestampAsDateTime } from "../utils/etherAndDateFormatting.ts";
import { LOCAL_HARDHAT_CHAIN_ID } from "../constants/rental.ts";
import type { WalletConnectionState } from "../hooks/useWalletConnection.ts";
import { Icon } from "./Icon.tsx";

interface WalletConnectionPanelProps {
  walletConnection: WalletConnectionState;
  isWalletExtensionAvailable: boolean;
  contractAddress?: string;
  rentalSnapshot?: EquipmentRentalSnapshot;
  isTransactionPending: boolean;
  isRefreshingRentalData: boolean;
  contractReadErrorMessage: string;
  connectWallet: () => Promise<void>;
  refreshRentalData: () => void;
}

export function WalletConnectionPanel({
  walletConnection,
  isWalletExtensionAvailable,
  contractAddress,
  rentalSnapshot,
  isTransactionPending,
  isRefreshingRentalData,
  contractReadErrorMessage,
  connectWallet,
  refreshRentalData,
}: WalletConnectionPanelProps) {
  const isCorrectNetwork = walletConnection.chainId === LOCAL_HARDHAT_CHAIN_ID;

  return (
    <div className="connection-panel">
      <div className="connection-bar">
        <details className="connection-details">
          <summary>
            <span
              className={`network-dot ${isCorrectNetwork ? "connected" : ""}`}
            />
            {isCorrectNetwork
              ? "Hardhat vietinis tinklas"
              : "Piniginė ir ryšys"}
            <span className="connection-caption">Ryšio informacija</span>
          </summary>
          <div className="connection-content">
            <h2>Piniginė ir ryšys</h2>
            <dl>
              <dt>Aktyvi paskyra</dt>
              <dd className="address">
                {walletConnection.accountAddress ?? "Neprisijungta"}
              </dd>
              <dt>Tinklas</dt>
              <dd>
                {isCorrectNetwork
                  ? "Hardhat vietinis (31337)"
                  : (walletConnection.chainId?.toString() ?? "Nenustatytas")}
              </dd>
              <dt>Sutartis</dt>
              <dd className="address">
                {contractAddress ?? "Dar nepatikrinta"}
              </dd>
            </dl>
            {isWalletExtensionAvailable && (
              <button
                className="secondary"
                disabled={walletConnection.isConnecting || isTransactionPending}
                onClick={() => void connectWallet()}
              >
                Atkurti piniginės ryšį
              </button>
            )}
            {rentalSnapshot && (
              <p className="hint">
                Blokas #{rentalSnapshot.blockNumber} ·{" "}
                {formatUnixTimestampAsDateTime(
                  rentalSnapshot.blockTimestampSeconds,
                )}
                . Duomenys tikrinami kas 12 s. Laikas tarp blokų apytikslis;
                galutinį sprendimą priima sutartis.
              </p>
            )}
          </div>
        </details>
        <button
          className="refresh-button"
          disabled={
            isRefreshingRentalData ||
            walletConnection.isConnecting ||
            !walletConnection.blockchainProvider
          }
          onClick={refreshRentalData}
        >
          <Icon
            name="refresh"
            className={isRefreshingRentalData ? "spinning" : ""}
          />
          <span>{isRefreshingRentalData ? "Atnaujinama…" : "Atnaujinti"}</span>
        </button>
      </div>
      {!isWalletExtensionAvailable && (
        <p className="error" role="alert">
          MetaMask nerasta. Įdiekite naršyklės MetaMask plėtinį ir iš naujo
          atverkite šį puslapį.
        </p>
      )}
      {!isCorrectNetwork &&
        isWalletExtensionAvailable &&
        !walletConnection.isConnecting && (
          <p className="error" role="alert">
            Pasirinkite MetaMask vietinį tinklą: RPC http://127.0.0.1:8545,
            grandinės ID 31337, valiuta ETH. Kitame tinkle transakcijos
            neleidžiamos.
          </p>
        )}
      {walletConnection.connectionErrorMessage && (
        <p className="error" role="alert">
          {walletConnection.connectionErrorMessage}
        </p>
      )}
      {contractReadErrorMessage && (
        <div className="error" role="alert">
          <p>{contractReadErrorMessage}</p>
          <p>
            Paleiskite vietinį mazgą ir įdiekite sutartį, tada atnaujinkite
            duomenis.
          </p>
          <details>
            <summary>Vietinio paleidimo komandos</summary>
            <p>
              <code>npm run node</code>, kitame terminale{" "}
              <code>npm run deploy -- --network localhost</code>. Tai sukuria{" "}
              <code>frontend/public/deployment.json</code>.
            </p>
          </details>
        </div>
      )}
    </div>
  );
}
