import assert from "node:assert/strict";
import { after, test } from "node:test";
import { network } from "hardhat";

const connection = await network.create();
const { ethers } = connection;

after(async () => {
  await connection.close();
});

test("local accounts are distinct and funded", async () => {
  assert.equal((await ethers.provider.getNetwork()).chainId, 31337n);
  const accounts = (await ethers.getSigners()).slice(0, 4);
  const addresses = accounts.map((account) => account.address);

  assert.equal(new Set(addresses).size, 4);

  for (const address of addresses) {
    assert.notEqual(address, ethers.ZeroAddress);
    assert.ok(await ethers.provider.getBalance(address) > 0n);
  }
});

test("a compiled Solidity contract can be deployed and read through ethers", async () => {
  const [deployer] = await ethers.getSigners();
  const setupCheck = await ethers.deployContract("SetupCheck", [], deployer);
  await setupCheck.waitForDeployment();

  assert.notEqual(await ethers.provider.getCode(await setupCheck.getAddress()), "0x");
  assert.equal(await setupCheck.deployer(), deployer.address);
});
