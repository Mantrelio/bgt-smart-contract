import { formatEther } from "ethers";

export function formatWeiAsEther(amountWei: bigint): string {
  return `${formatEther(amountWei)} ETH`;
}

export function formatUnixTimestampAsDateTime(
  unixTimestampSeconds: bigint,
): string {
  return new Date(Number(unixTimestampSeconds) * 1000).toLocaleString("lt-LT");
}
