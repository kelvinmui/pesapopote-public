import { Networks } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";

import {
  readServerEnv,
  TESTNET_NETWORK_PASSPHRASE,
  TESTNET_RPC_URL,
} from "./env";

describe("readServerEnv", () => {
  it("defaults all Stellar configuration to Testnet", () => {
    expect(readServerEnv({})).toEqual({
      STELLAR_RPC_URL: TESTNET_RPC_URL,
      STELLAR_NETWORK_PASSPHRASE: TESTNET_NETWORK_PASSPHRASE,
    });
  });

  it("rejects the public network passphrase", () => {
    expect(() =>
      readServerEnv({ STELLAR_NETWORK_PASSPHRASE: Networks.PUBLIC }),
    ).toThrow();
  });
});
