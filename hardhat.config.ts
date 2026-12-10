import { configVariable, defineConfig } from "hardhat/config";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import hardhatEthers from "@nomicfoundation/hardhat-ethers";
import hardhatNodeTestRunner from "@nomicfoundation/hardhat-node-test-runner";

const environmentFile = new URL(".env", import.meta.url);
if (existsSync(environmentFile)) loadEnvFile(environmentFile);

export default defineConfig({
  plugins: [hardhatEthers, hardhatNodeTestRunner],
  solidity: "0.8.28",
  networks: {
    default: {
      type: "edr-simulated",
      chainType: "l1",
      chainId: 31337,
    },
    localhost: {
      type: "http",
      chainType: "l1",
      url: "http://127.0.0.1:8545",
      chainId: 31337,
    },
    sepolia: {
      type: "http",
      chainType: "l1",
      url: configVariable("SEPOLIA_RPC_URL"),
      chainId: 11155111,
      accounts: [configVariable("SEPOLIA_PRIVATE_KEY")],
    },
  },
});
