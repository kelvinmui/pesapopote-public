import { describe, expect, it } from "vitest";

import {
  assetAmountToMinor,
  decryptSecret,
  encryptSecret,
  minorToAssetAmount,
  readFunderKeypair,
  readWalletEncryptionKey,
} from "./wallets";

describe("wallet secret envelope", () => {
  it("round-trips through AES-256-GCM", () => {
    const key = readWalletEncryptionKey({
      WALLET_ENCRYPTION_KEY: "ab".repeat(32),
    });
    const envelope = encryptSecret("SAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", key);
    expect(decryptSecret(envelope, key)).toBe(
      "SAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    );
  });

  it("fails closed on the wrong key or truncated data", () => {
    const key = readWalletEncryptionKey({ WALLET_ENCRYPTION_KEY: "ab".repeat(32) });
    const other = readWalletEncryptionKey({ WALLET_ENCRYPTION_KEY: "cd".repeat(32) });
    const envelope = encryptSecret("Ssecret", key);
    expect(() => decryptSecret(envelope, other)).toThrow();
    expect(() => decryptSecret(Buffer.alloc(10), key)).toThrow();
  });

  it("rejects malformed encryption keys", () => {
    expect(() => readWalletEncryptionKey({})).toThrow();
    expect(() => readWalletEncryptionKey({ WALLET_ENCRYPTION_KEY: "short" })).toThrow();
  });

  it("rejects a funder secret that is not the distributor", () => {
    expect(() =>
      readFunderKeypair({
        DEMO_FUNDER_SECRET:
          "SB3XK7XK7XK7XK7XK7XK7XK7XK7XK7XK7XK7XK7XK7XK7XK7XK7XK7X",
      }),
    ).toThrow();
    expect(() => readFunderKeypair({})).toThrow();
  });
});

describe("KESD minor-unit conversions (integer math only)", () => {
  it("formats minor units as 7-decimal asset amounts", () => {
    expect(minorToAssetAmount(1n)).toBe("0.0100000");
    expect(minorToAssetAmount(100n)).toBe("1.0000000");
    expect(minorToAssetAmount(2_000_000n)).toBe("20000.0000000");
    expect(() => minorToAssetAmount(0n)).toThrow();
  });

  it("parses Horizon balances back to minor units", () => {
    expect(assetAmountToMinor("20000.0000000")).toBe(2_000_000n);
    expect(assetAmountToMinor("0.0100000")).toBe(1n);
    expect(assetAmountToMinor("99.9999999")).toBe(9_999n);
    expect(assetAmountToMinor("0.0000000")).toBe(0n);
  });
});
