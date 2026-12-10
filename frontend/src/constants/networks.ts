export interface SupportedNetwork {
  name: string;
  explorerUrl?: string;
}

export function getSupportedNetwork(
  chainId: number | bigint | undefined,
): SupportedNetwork | undefined {
  switch (chainId === undefined ? undefined : Number(chainId)) {
    case 31337:
      return { name: "Hardhat vietinis" };
    case 11155111:
      return { name: "Sepolia", explorerUrl: "https://sepolia.etherscan.io" };
    default:
      return undefined;
  }
}

export function isDeploymentNetwork(
  walletChainId: bigint | undefined,
  deploymentChainId: number | undefined,
): boolean {
  return (
    deploymentChainId !== undefined &&
    !!getSupportedNetwork(deploymentChainId) &&
    walletChainId === BigInt(deploymentChainId)
  );
}
