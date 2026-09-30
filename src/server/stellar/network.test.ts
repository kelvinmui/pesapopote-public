import { Networks } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";

import { readServerEnv } from "@/src/server/config/env";

import { checkStellarTestnetConnectivity } from "./network";

describe("checkStellarTestnetConnectivity", () => {
  it("returns a normalized health result for Testnet", async () => {
    const result = await checkStellarTestnetConnectivity(
      {
        getHealth: async () => ({ status: "healthy", latestLedger: 123 }),
        getNetwork: async () => ({
          passphrase: Networks.TESTNET,
          protocolVersion: "27",
        }),
      },
      readServerEnv({}),
    );

    expect(result).toMatchObject({
      network: "TESTNET",
      status: "healthy",
      latestLedger: 123,
      protocolVersion: 27,
    });
    expect(result.elapsedMs).toBeGreaterThanOrEqual(0);
  });

  it("rejects an RPC endpoint reporting a different network", async () => {
    await expect(
      checkStellarTestnetConnectivity(
        {
          getHealth: async () => ({ status: "healthy", latestLedger: 123 }),
          getNetwork: async () => ({
            passphrase: Networks.PUBLIC,
            protocolVersion: "26",
          }),
        },
        readServerEnv({}),
      ),
    ).rejects.toThrow("non-Testnet");
  });
});
