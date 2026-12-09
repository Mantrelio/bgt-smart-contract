import { pages } from "../../constants/navigation.ts";
import type { PageId } from "../../constants/navigation.ts";
import type { WalletConnectionState } from "../../hooks/useWalletConnection.ts";
import { Icon } from "../Icon.tsx";

interface WorkspaceHeaderProps {
  currentPage: PageId;
  walletConnection: WalletConnectionState;
  isWalletExtensionAvailable: boolean;
  isTransactionPending: boolean;
  connectWallet: () => Promise<void>;
}

export function WorkspaceHeader({
  currentPage,
  walletConnection,
  isWalletExtensionAvailable,
  isTransactionPending,
  connectWallet,
}: WorkspaceHeaderProps) {
  return (
    <header className="topbar">
      <span className="breadcrumb">
        Darbo erdvė <span>/</span>{" "}
        <strong>
          {pages.find((page) => page.id === currentPage)?.label}
        </strong>
      </span>
      <button
        className={
          walletConnection.accountAddress
            ? "secondary wallet-button"
            : "wallet-button"
        }
        disabled={
          !isWalletExtensionAvailable ||
          walletConnection.isConnecting ||
          isTransactionPending
        }
        onClick={() => void connectWallet()}
        aria-label={
          walletConnection.accountAddress
            ? `Aktyvi paskyra ${walletConnection.accountAddress}. Atkurti piniginės ryšį`
            : "Prijungti piniginę"
        }
        title={
          walletConnection.accountAddress
            ? "Atkurti piniginės ryšį"
            : undefined
        }
      >
        <Icon name="wallet" />
        {walletConnection.isConnecting
          ? "Jungiamasi…"
          : walletConnection.accountAddress
            ? `${walletConnection.accountAddress.slice(0, 6)}…${walletConnection.accountAddress.slice(-4)}`
            : "Prijungti piniginę"}
      </button>
    </header>
  );
}
