import { network } from "hardhat";

const connection = await network.create();

try {
  const { ethers } = connection;
  const accounts = (await ethers.getSigners()).slice(0, 4);

  for (const [index, account] of accounts.entries()) {
    const balance = await ethers.provider.getBalance(account.address);
    console.log(`Account ${index}: ${account.address} (${ethers.formatEther(balance)} ETH)`);
  }
} finally {
  await connection.close();
}
