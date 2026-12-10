import type {
  ContractDeploymentConfiguration,
  EquipmentRentalSnapshot,
} from "../lib/equipmentRentalContract.ts";
import { formatUnixTimestampAsDateTime } from "../utils/etherAndDateFormatting.ts";
import { getSupportedNetwork, isDeploymentNetwork } from "../constants/networks.ts";
import type { WalletConnectionState } from "../hooks/useWalletConnection.ts";
import { Icon } from "./Icon.tsx";

interface WalletConnectionPanelProps {
  walletConnection: WalletConnectionState;
  isWalletExtensionAvailable: boolean;
  deploymentConfiguration?: ContractDeploymentConfiguration;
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
  deploymentConfiguration,
  rentalSnapshot,
  isTransactionPending,
  isRefreshingRentalData,
  contractReadErrorMessage,
  connectWallet,
  refreshRentalData,
}: WalletConnectionPanelProps) {
  const expectedNetwork = getSupportedNetwork(deploymentConfiguration?.chainId);
  const walletNetwork = getSupportedNetwork(walletConnection.chainId);
  const isCorrectNetwork = isDeploymentNetwork(
    walletConnection.chainId,
    deploymentConfiguration?.chainId,
  );

  return (
    <div className="connection-panel">
      <div className="connection-bar">
        <details className="connection-details">
          <summary>
            <span
              className={`network-dot ${isCorrectNetwork ? "connected" : ""}`}
            />
            {isCorrectNetwork
              ? `${expectedNetwork!.name} tinklas`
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
                {walletNetwork
                  ? `${walletNetwork.name} (${walletConnection.chainId})`
                  : (walletConnection.chainId?.toString() ?? "Nenustatytas")}
              </dd>
              <dt>Sutarties tinklas</dt>
              <dd>
                {expectedNetwork
                  ? `${expectedNetwork.name} (${deploymentConfiguration!.chainId})`
                  : "Konfigūracija neįkelta"}
              </dd>
              <dt>Sutartis</dt>
              <dd className="address">
                {deploymentConfiguration?.contractAddress ?? "Dar nepatikrinta"}
                {expectedNetwork?.explorerUrl && deploymentConfiguration && (
                  <p>
                    <a
                      href={`${expectedNetwork.explorerUrl}/address/${deploymentConfiguration.contractAddress}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Peržiūrėti Etherscan
                    </a>
                  </p>
                )}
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
            (!!deploymentConfiguration && !walletConnection.blockchainProvider)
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
        walletConnection.chainId !== undefined &&
        !!expectedNetwork &&
        isWalletExtensionAvailable &&
        !walletConnection.isConnecting && (
          <p className="error" role="alert">
            Pasirinkite MetaMask tinklą „{expectedNetwork.name}“ (grandinės ID{" "}
            {deploymentConfiguration!.chainId}). Piniginė šiam puslapiui praneša
            tinklo ID {walletConnection.chainId.toString()}. Kitame tinkle
            transakcijos neleidžiamos.
          </p>
        )}
      {walletConnection.chainId === undefined &&
        isWalletExtensionAvailable &&
        !walletConnection.isConnecting &&
        !walletConnection.connectionErrorMessage && (
          <p className="error" role="alert">
            Nepavyko nustatyti MetaMask tinklo. Atkurkite piniginės ryšį.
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
            Patikrinkite tinklo ryšį ir sutarties konfigūraciją, tada atnaujinkite
            duomenis.
          </p>
        </div>
      )}
    </div>
  );
}
