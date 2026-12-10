import { getAddress, parseEther, ZeroAddress } from "ethers";

export function getDeploymentSettings(
  networkName: string,
  chainId: bigint,
  ownerAddress: string,
  arbitratorAddress: string | undefined,
) {
  const isSepolia = networkName === "sepolia";
  if (
    (isSepolia && chainId !== 11155111n) ||
    (!isSepolia &&
      (!["default", "localhost"].includes(networkName) || chainId !== 31337n))
  ) {
    throw new Error("Deploy only to the configured local network or Sepolia.");
  }
  if (!arbitratorAddress) {
    throw new Error("Set SEPOLIA_ARBITRATOR_ADDRESS to the arbitrator's public address.");
  }
  const arbitrator = getAddress(arbitratorAddress);
  if (arbitrator === ZeroAddress || arbitrator === getAddress(ownerAddress)) {
    throw new Error("The arbitrator must be nonzero and different from the owner.");
  }

  return {
    arbitratorAddress: arbitrator,
    rentalFee: parseEther(isSepolia ? "0.0001" : "0.01"),
    deposit: parseEther(isSepolia ? "0.001" : "0.1"),
    responsePeriod: 3600,
    rentalDuration: 86400,
  };
}
