import { useEffect, useState } from "react";
import { loadContractDeployment } from "../lib/equipmentRentalContract.ts";
import type { ContractDeploymentConfiguration } from "../lib/equipmentRentalContract.ts";
import { getWalletOrContractErrorMessage } from "../utils/walletAndContractErrors.ts";

export function useContractDeployment() {
  const [deploymentConfiguration, setDeploymentConfiguration] =
    useState<ContractDeploymentConfiguration>();
  const [deploymentErrorMessage, setDeploymentErrorMessage] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let isActive = true;
    setDeploymentConfiguration(undefined);
    setDeploymentErrorMessage("");
    void loadContractDeployment().then(
      (configuration) => {
        if (isActive) setDeploymentConfiguration(configuration);
      },
      (error: unknown) => {
        if (isActive) {
          setDeploymentErrorMessage(getWalletOrContractErrorMessage(error));
        }
      },
    );
    return () => {
      isActive = false;
    };
  }, [reloadCount]);

  return {
    deploymentConfiguration,
    deploymentErrorMessage,
    reloadDeployment: () => setReloadCount((count) => count + 1),
  };
}
