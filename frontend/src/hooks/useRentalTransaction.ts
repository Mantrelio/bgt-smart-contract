import { useRef, useState } from "react";
import type { RefObject } from "react";
import { Contract } from "ethers";
import type { TransactionResponse } from "ethers";
import { getWalletOrContractErrorMessage } from "../utils/walletAndContractErrors.ts";
import { rentalActionLabels } from "../constants/rental.ts";
import { isDeploymentNetwork } from "../constants/networks.ts";
import { addressesMatch } from "../utils/rentalRules.ts";
import type {
  EquipmentListingTerms,
  RentalContractAction,
} from "../types/rental.ts";
import type { WalletRentalData } from "./useEquipmentRentalData.ts";
import type {
  BrowserWalletProvider,
  WalletConnectionState,
} from "./useWalletConnection.ts";

export type RentalTransactionRequest =
  | {
      contractAction: "addItem";
      listingTerms: EquipmentListingTerms;
    }
  | {
      contractAction: RentalContractAction;
      equipmentId?: bigint;
      rentalId?: bigint;
      depositAllocationWei?: bigint;
      reservationPaymentWei?: bigint;
    };

export type SubmitRentalTransaction = (
  transactionRequest: RentalTransactionRequest,
) => Promise<void>;

export interface RentalTransactionFeedback {
  chainId: number;
  walletSessionId: number;
  contractAction: "addItem" | RentalContractAction;
  equipmentId?: bigint;
  rentalId?: bigint;
  message: string;
  transactionHash?: string;
  hasFailed?: boolean;
}

interface RentalTransactionOptions {
  walletConnection: WalletConnectionState;
  walletProvider?: BrowserWalletProvider;
  walletSessionIdRef: RefObject<number>;
  walletRentalData?: WalletRentalData;
  contractReadErrorMessage: string;
  onTransactionConfirmed: () => void;
}

export function useRentalTransaction({
  walletConnection,
  walletProvider,
  walletSessionIdRef,
  walletRentalData,
  contractReadErrorMessage,
  onTransactionConfirmed,
}: RentalTransactionOptions) {
  const [isTransactionPending, setIsTransactionPending] = useState(false);

  const transactionInProgressRef = useRef(false);
  const [transactionFeedback, setTransactionFeedback] =
    useState<RentalTransactionFeedback>();
  const currentWalletTransactionFeedback =
    transactionFeedback?.walletSessionId === walletConnection.sessionId
      ? transactionFeedback
      : undefined;

  const submitTransaction: SubmitRentalTransaction = async (
    transactionRequest,
  ) => {
    const { contractAction } = transactionRequest;
    if (
      transactionInProgressRef.current ||
      !walletProvider ||
      !walletConnection.blockchainProvider ||
      !walletConnection.accountAddress ||
      !walletRentalData ||
      contractReadErrorMessage ||
      walletConnection.sessionId !== walletSessionIdRef.current
    ) {
      return;
    }

    const transactionWalletSessionId = walletConnection.sessionId;
    const blockchainProvider = walletConnection.blockchainProvider;
    const senderAddress = walletConnection.accountAddress;
    const { deploymentConfiguration } = walletRentalData;

    const isTransactionSessionCurrent = () =>
      transactionWalletSessionId === walletSessionIdRef.current;

    const reportTransactionStatus = (
      message: string,
      transactionHash?: string,
      hasFailed = false,
    ) => {
      if (isTransactionSessionCurrent()) {
        setTransactionFeedback({
          chainId: deploymentConfiguration.chainId,
          walletSessionId: transactionWalletSessionId,
          contractAction,
          equipmentId:
            "equipmentId" in transactionRequest
              ? transactionRequest.equipmentId
              : undefined,
          rentalId:
            "rentalId" in transactionRequest
              ? transactionRequest.rentalId
              : undefined,
          message,
          transactionHash,
          hasFailed,
        });
      }
    };

    transactionInProgressRef.current = true;
    setIsTransactionPending(true);

    let transactionHash: string | undefined;

    try {
      reportTransactionStatus(
        `${rentalActionLabels[contractAction]}: laukia patvirtinimo MetaMask piniginėje.`,
      );

      const [walletChainId, authorizedAccountAddresses] = await Promise.all([
        walletProvider.request({ method: "eth_chainId" }),
        walletProvider.request({ method: "eth_accounts" }) as Promise<string[]>,
      ]);

      if (
        !isDeploymentNetwork(
          BigInt(walletChainId as string),
          deploymentConfiguration.chainId,
        ) ||
        !addressesMatch(authorizedAccountAddresses[0], senderAddress) ||
        !isTransactionSessionCurrent()
      ) {
        throw new Error(
          "Pasikeitė paskyra arba tinklas. Atnaujinkite duomenis ir pakartokite veiksmą.",
        );
      }

      if (
        (await blockchainProvider.getCode(
          deploymentConfiguration.contractAddress,
        )) === "0x"
      ) {
        throw new Error(
          "Sutarties nėra. Įdiekite ją iš naujo ir atnaujinkite duomenis.",
        );
      }

      const transactionSigner =
        await blockchainProvider.getSigner(senderAddress);

      if (!isTransactionSessionCurrent()) {
        return;
      }

      const equipmentRentalContract = new Contract(
        deploymentConfiguration.contractAddress,
        deploymentConfiguration.abi,
        transactionSigner,
      );

      const contractFunctionArguments: (string | bigint)[] = [];
      let reservationPaymentWei: bigint | undefined;

      if (transactionRequest.contractAction === "addItem") {
        const terms = transactionRequest.listingTerms;
        contractFunctionArguments.push(
          terms.description,
          terms.rentalFeeWei,
          terms.depositWei,
          terms.rentalDurationSeconds,
        );
      } else {
        const { equipmentId, rentalId, depositAllocationWei } =
          transactionRequest;
        reservationPaymentWei = transactionRequest.reservationPaymentWei;
        if (contractAction === "reserve" && equipmentId !== undefined) {
          contractFunctionArguments.push(equipmentId);
        } else if (rentalId !== undefined) {
          contractFunctionArguments.push(rentalId);
        }
        if (depositAllocationWei !== undefined) {
          contractFunctionArguments.push(depositAllocationWei);
        }
      }

      const submittedTransaction = (await equipmentRentalContract.getFunction(
        contractAction,
      )(
        ...contractFunctionArguments,
        ...(reservationPaymentWei === undefined
          ? []
          : [{ value: reservationPaymentWei }]),
      )) as TransactionResponse;

      transactionHash = submittedTransaction.hash;
      reportTransactionStatus(
        "Transakcija pateikta. Laukiama patvirtinimo bloke.",
        submittedTransaction.hash,
      );

      const transactionReceipt = await submittedTransaction.wait();

      if (!transactionReceipt || transactionReceipt.status !== 1) {
        throw new Error("Transakcija nepatvirtinta sėkmingai.");
      }

      reportTransactionStatus(
        `Transakcija patvirtinta. Atliktas veiksmas: „${rentalActionLabels[contractAction]}“.`,
        transactionReceipt.hash,
      );

      if (isTransactionSessionCurrent()) {
        onTransactionConfirmed();
      }
    } catch (error) {
      reportTransactionStatus(
        getWalletOrContractErrorMessage(error),
        transactionHash,
        true,
      );
    } finally {
      transactionInProgressRef.current = false;
      setIsTransactionPending(false);
    }
  };

  return {
    isTransactionPending,
    transactionFeedback: currentWalletTransactionFeedback,
    submitTransaction,
  };
}
