import { useEffect, useRef, useState } from "react";
import { BrowserProvider, getAddress } from "ethers";
import type { Eip1193Provider } from "ethers";
import { getWalletOrContractErrorMessage } from "../utils/walletAndContractErrors.ts";
import { LOCAL_HARDHAT_CHAIN_ID } from "../constants/rental.ts";

export interface BrowserWalletProvider extends Eip1193Provider {
  on(event: string, listener: (...args: unknown[]) => void): void;
  removeListener(event: string, listener: (...args: unknown[]) => void): void;
}
declare global {
  interface Window {
    ethereum?: BrowserWalletProvider;
  }
}

export interface WalletConnectionState {
  sessionId: number;
  accountAddress?: string;
  chainId?: bigint;
  blockchainProvider?: BrowserProvider;
  isConnecting: boolean;
  connectionErrorMessage?: string;
}

export function useWalletConnection() {
  const walletProvider = window.ethereum;
  const walletSessionIdRef = useRef(0);
  const blockchainProviderRef = useRef<BrowserProvider | undefined>(undefined);
  const [walletConnection, setWalletConnection] =
    useState<WalletConnectionState>({
      sessionId: 0,
      isConnecting: !!walletProvider,
    });

  function resetWalletSession(): number {
    const nextWalletSessionId = ++walletSessionIdRef.current;

    blockchainProviderRef.current?.destroy();
    blockchainProviderRef.current = undefined;
    setWalletConnection({ sessionId: nextWalletSessionId, isConnecting: true });

    return nextWalletSessionId;
  }

  async function synchronizeWalletConnection(
    shouldRequestAccountAccess = false,
  ) {
    if (!walletProvider) {
      return;
    }

    const synchronizationSessionId = resetWalletSession();

    try {
      const authorizedAccountAddresses = (await walletProvider.request({
        method: shouldRequestAccountAccess
          ? "eth_requestAccounts"
          : "eth_accounts",
      })) as string[];
      const chainId = BigInt(
        (await walletProvider.request({ method: "eth_chainId" })) as string,
      );

      if (synchronizationSessionId !== walletSessionIdRef.current) {
        return;
      }

      const blockchainProvider =
        chainId === LOCAL_HARDHAT_CHAIN_ID
          ? new BrowserProvider(walletProvider, undefined, { cacheTimeout: -1 })
          : undefined;

      if (blockchainProvider) {
        blockchainProvider.pollingInterval = 2000;
      }

      blockchainProviderRef.current = blockchainProvider;
      setWalletConnection({
        sessionId: synchronizationSessionId,
        accountAddress: authorizedAccountAddresses[0]
          ? getAddress(authorizedAccountAddresses[0])
          : undefined,
        chainId,
        blockchainProvider,
        isConnecting: false,
      });
    } catch (error) {
      if (synchronizationSessionId === walletSessionIdRef.current) {
        setWalletConnection({
          sessionId: synchronizationSessionId,
          isConnecting: false,
          connectionErrorMessage: getWalletOrContractErrorMessage(error),
        });
      }
    }
  }

  useEffect(() => {
    if (!walletProvider) {
      return;
    }

    const handleWalletConnectionChange = () => {
      void synchronizeWalletConnection();
    };

    const handleWalletDisconnect = () => {
      const disconnectedSessionId = resetWalletSession();
      setWalletConnection({
        sessionId: disconnectedSessionId,
        isConnecting: false,
        connectionErrorMessage:
          "MetaMask atsijungė nuo tinklo. Atkurkite ryšį ir prisijunkite dar kartą.",
      });
    };

    walletProvider.on("accountsChanged", handleWalletConnectionChange);
    walletProvider.on("chainChanged", handleWalletConnectionChange);
    walletProvider.on("connect", handleWalletConnectionChange);
    walletProvider.on("disconnect", handleWalletDisconnect);
    void synchronizeWalletConnection();

    return () => {
      walletSessionIdRef.current++;
      blockchainProviderRef.current?.destroy();
      walletProvider.removeListener(
        "accountsChanged",
        handleWalletConnectionChange,
      );
      walletProvider.removeListener(
        "chainChanged",
        handleWalletConnectionChange,
      );
      walletProvider.removeListener("connect", handleWalletConnectionChange);
      walletProvider.removeListener("disconnect", handleWalletDisconnect);
    };
  }, [walletProvider]);

  return {
    walletConnection,
    walletProvider,
    walletSessionIdRef,
    connectWallet: () => synchronizeWalletConnection(true),
  };
}
