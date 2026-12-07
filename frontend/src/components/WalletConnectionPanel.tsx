import type { EquipmentRentalSnapshot } from "../lib/equipmentRentalContract.ts";
import { formatUnixTimestampAsDateTime } from "../utils/etherAndDateFormatting.ts";
import { LOCAL_HARDHAT_CHAIN_ID } from "../constants/rental.ts";
import type { WalletConnectionState } from "../hooks/useWalletConnection.ts";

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
  return (
    <section className="panel" aria-labelledby="wallet-title">
      <h2 id="wallet-title">Piniginė ir ryšys</h2>

      {!isWalletExtensionAvailable && (
        <p className="error">
          MetaMask nerasta. Įdiekite naršyklės MetaMask plėtinį ir iš naujo
          atverkite šį puslapį.
        </p>
      )}

      {walletConnection.isConnecting && (
        <p role="status">Tikrinamas piniginės ryšys…</p>
      )}

      <dl>
        <dt>Aktyvi paskyra</dt>
        <dd className="address">
          {walletConnection.accountAddress ?? "Neprisijungta"}
        </dd>

        <dt>Tinklas</dt>
        <dd>
          {walletConnection.chainId === LOCAL_HARDHAT_CHAIN_ID
            ? "Hardhat vietinis (31337)"
            : (walletConnection.chainId?.toString() ?? "Nenustatytas")}
        </dd>

        <dt>Sutartis</dt>
        <dd className="address">{contractAddress ?? "Dar nepatikrinta"}</dd>
      </dl>

      {isWalletExtensionAvailable && (
        <div className="actions">
          <button
            disabled={walletConnection.isConnecting || isTransactionPending}
            onClick={() => void connectWallet()}
          >
            {walletConnection.accountAddress
              ? "Atkurti piniginės ryšį"
              : "Prisijungti prie MetaMask"}
          </button>

          <button
            className="secondary"
            disabled={
              isRefreshingRentalData ||
              walletConnection.isConnecting ||
              !walletConnection.blockchainProvider
            }
            onClick={() => refreshRentalData()}
          >
            Atnaujinti duomenis
          </button>
        </div>
      )}

      {walletConnection.chainId !== LOCAL_HARDHAT_CHAIN_ID &&
        isWalletExtensionAvailable &&
        !walletConnection.isConnecting && (
          <p className="error">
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
            Paleiskite <code>npm run node</code>, kitame terminale{" "}
            <code>npm run deploy -- --network localhost</code>, tada
            atnaujinkite duomenis. Tai sukuria{" "}
            <code>frontend/public/deployment.json</code>.
          </p>
        </div>
      )}

      {isRefreshingRentalData && (
        <p role="status">Atnaujinami sutarties duomenys…</p>
      )}

      {rentalSnapshot && (
        <p className="hint">
          Blokas #{rentalSnapshot.blockNumber}, jo laikas{" "}
          {formatUnixTimestampAsDateTime(rentalSnapshot.blockTimestampSeconds)}.
          Terminų laikas tarp blokų apskaičiuojamas apytiksliai; naujas blokas
          jį patikslina. Galutinį sprendimą priima sutartis. Duomenys taip pat
          tikrinami kas 12 s.
        </p>
      )}
    </section>
  );
}
