import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { parseEther, ZeroAddress } from "ethers";
import { getDeploymentSettings } from "../scripts/deployment-settings.js";

const owner = "0x1111111111111111111111111111111111111111";
const arbitrator = "0x2222222222222222222222222222222222222222";

describe("Deployment settings", () => {
  test("Sepolia uses a public arbitrator address and smaller demo amounts", () => {
    const settings = getDeploymentSettings("sepolia", 11155111n, owner, arbitrator);
    assert.equal(settings.arbitratorAddress, arbitrator);
    assert.equal(settings.rentalFee + settings.deposit, parseEther("0.0011"));
    assert.equal(settings.responsePeriod, 3600);
    assert.equal(settings.rentalDuration, 86400);
  });

  test("local deployments keep their original demo amounts", () => {
    for (const networkName of ["default", "localhost"]) {
      const settings = getDeploymentSettings(networkName, 31337n, owner, arbitrator);
      assert.equal(settings.rentalFee, parseEther("0.01"));
      assert.equal(settings.deposit, parseEther("0.1"));
    }
  });

  test("wrong chains and unsupported networks are rejected before deployment", () => {
    for (const [networkName, chainId] of [
      ["sepolia", 1n], ["sepolia", 31337n], ["localhost", 11155111n],
      ["mainnet", 1n], ["unknown", 31337n],
    ] as const) {
      assert.throws(() => getDeploymentSettings(networkName, chainId, owner, arbitrator));
    }
  });

  test("missing, invalid, zero and owner-equal arbitrators are rejected", () => {
    for (const invalidArbitrator of [undefined, "", "invalid", ZeroAddress, owner]) {
      assert.throws(() => getDeploymentSettings("sepolia", 11155111n, owner, invalidArbitrator));
    }
  });
});
