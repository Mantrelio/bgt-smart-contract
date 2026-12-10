import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { readEquipmentRentalSnapshot } from "../lib/equipmentRentalContract.ts";
import type {
  ContractDeploymentConfiguration,
  EquipmentRentalSnapshot,
} from "../lib/equipmentRentalContract.ts";
import { getWalletOrContractErrorMessage } from "../utils/walletAndContractErrors.ts";
import type { WalletConnectionState } from "./useWalletConnection.ts";

export interface WalletRentalData {
  walletSessionId: number;
  deploymentConfiguration: ContractDeploymentConfiguration;
  rentalSnapshot: EquipmentRentalSnapshot;
  blockObservedAtMilliseconds: number;
}

interface BlockTimeReference {
  walletSessionId: number;
  blockNumber: number;
  blockTimestampSeconds: bigint;
  blockObservedAtMilliseconds: number;
}

export function useEquipmentRentalData(
  walletConnection: WalletConnectionState,
  walletSessionIdRef: RefObject<number>,
  deploymentConfiguration?: ContractDeploymentConfiguration,
) {
  const [loadedRentalData, setLoadedRentalData] = useState<WalletRentalData>();
  const [contractReadErrorMessage, setContractReadErrorMessage] = useState("");
  const [refreshRequestCount, setRefreshRequestCount] = useState(0);
  const [isRefreshingRentalData, setIsRefreshingRentalData] = useState(false);
  const [currentTimeMilliseconds, setCurrentTimeMilliseconds] = useState(
    Date.now(),
  );
  const blockTimeReferenceRef = useRef<BlockTimeReference | undefined>(
    undefined,
  );

  const currentWalletRentalData =
    loadedRentalData?.walletSessionId === walletConnection.sessionId &&
    loadedRentalData?.deploymentConfiguration === deploymentConfiguration
      ? loadedRentalData
      : undefined;
  const refreshRentalData = () =>
    setRefreshRequestCount((previousRequestCount) => previousRequestCount + 1);

  useEffect(() => {
    const clockIntervalId = window.setInterval(
      () => setCurrentTimeMilliseconds(Date.now()),
      1000,
    );

    return () => window.clearInterval(clockIntervalId);
  }, []);

  useEffect(() => {
    let isReadEffectActive = true;
    let latestReadRequestId = 0;
    const blockchainProvider = walletConnection.blockchainProvider;

    setLoadedRentalData(undefined);
    setContractReadErrorMessage("");

    if (!blockchainProvider || !deploymentConfiguration) {
      setIsRefreshingRentalData(false);

      return;
    }

    const isWalletSessionCurrent = () =>
      isReadEffectActive &&
      walletConnection.sessionId === walletSessionIdRef.current;

    async function refreshRentalSnapshot() {
      const readRequestId = ++latestReadRequestId;

      setIsRefreshingRentalData(true);

      try {
        const rentalSnapshot = await readEquipmentRentalSnapshot(
          blockchainProvider!,
          deploymentConfiguration!,
          walletConnection.accountAddress,
        );

        if (
          !isWalletSessionCurrent() ||
          readRequestId !== latestReadRequestId
        ) {
          return;
        }

        const previousBlockTimeReference = blockTimeReferenceRef.current;

        if (
          !previousBlockTimeReference ||
          previousBlockTimeReference.walletSessionId !== walletConnection.sessionId ||
          previousBlockTimeReference.blockNumber !== rentalSnapshot.blockNumber ||
          previousBlockTimeReference.blockTimestampSeconds !== rentalSnapshot.blockTimestampSeconds
        ) {
          blockTimeReferenceRef.current = {
            walletSessionId: walletConnection.sessionId,
            blockNumber: rentalSnapshot.blockNumber,
            blockTimestampSeconds: rentalSnapshot.blockTimestampSeconds,
            blockObservedAtMilliseconds: Date.now(),
          };
        }

        setLoadedRentalData({
          walletSessionId: walletConnection.sessionId,
          deploymentConfiguration: deploymentConfiguration!,
          rentalSnapshot,
          blockObservedAtMilliseconds:
            blockTimeReferenceRef.current!.blockObservedAtMilliseconds,
        });
        setContractReadErrorMessage("");
      } catch (error) {
        if (isWalletSessionCurrent() && readRequestId === latestReadRequestId) {
          setContractReadErrorMessage(getWalletOrContractErrorMessage(error));
        }
      } finally {
        if (isWalletSessionCurrent() && readRequestId === latestReadRequestId) {
          setIsRefreshingRentalData(false);
        }
      }
    }

    void refreshRentalSnapshot();

    const handleNewBlock = () => {
      void refreshRentalSnapshot();
    };

    void blockchainProvider.on("block", handleNewBlock).catch((error) => {
      if (isWalletSessionCurrent()) {
        setContractReadErrorMessage(getWalletOrContractErrorMessage(error));
      }
    });

    const snapshotRefreshIntervalId = window.setInterval(() => {
      void refreshRentalSnapshot();
    }, 12000);

    return () => {
      isReadEffectActive = false;
      window.clearInterval(snapshotRefreshIntervalId);
      void blockchainProvider.off("block", handleNewBlock).catch(() => {});
    };
  }, [walletConnection, walletSessionIdRef, refreshRequestCount, deploymentConfiguration]);

  const elapsedSeconds = currentWalletRentalData
    ? Math.max(
        0,
        Math.floor(
          (currentTimeMilliseconds -
            currentWalletRentalData.blockObservedAtMilliseconds) /
            1000,
        ),
      )
    : 0;

  const estimatedChainTimestampSeconds = currentWalletRentalData
    ? currentWalletRentalData.rentalSnapshot.blockTimestampSeconds +
      BigInt(elapsedSeconds)
    : 0n;

  return {
    walletRentalData: currentWalletRentalData,
    contractReadErrorMessage,
    isRefreshingRentalData,
    estimatedChainTimestampSeconds,
    refreshRentalData,
  };
}
