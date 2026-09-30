import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import { Asset, Horizon, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { eq } from "drizzle-orm";

import { getDatabase } from "../db/client";
import { stellarWallets } from "../db/schema";
import { TESTNET_DEPLOYMENT } from "./testnet";

/**
 * Custodial Testnet wallets (demo only — never production custody).
 *
 * Each app user gets one classic Stellar Testnet account. The backend holds
 * the secret encrypted with WALLET_ENCRYPTION_KEY (32 bytes, hex) because the
 * Pot Engine requires the pot owner's own authorization and no secret may
 * live on the mobile device.
 *
 * Demo funding comes from the distributor (DEMO_FUNDER_SECRET): each wallet
 * gets a KESD trustline plus demo KESD. Friendbot supplies fee XLM.
 */

const HORIZON_URL = "https://horizon-testnet.stellar.org";
const FRIENDBOT_URL = "https://friendbot.stellar.org";
const DEMO_FUNDING_KESD = "100000";

export function readWalletEncryptionKey(
  env: Record<string, string | undefined> = process.env,
): Buffer {
  const hex = env.WALLET_ENCRYPTION_KEY ?? "";
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(
      "WALLET_ENCRYPTION_KEY must be 32 bytes as 64 hex characters. Generate one with: openssl rand -hex 32",
    );
  }
  return Buffer.from(hex, "hex");
}

export function readFunderKeypair(
  env: Record<string, string | undefined> = process.env,
): Keypair {
  const secret = env.DEMO_FUNDER_SECRET ?? "";
  if (!/^S[0-9A-Z]{55}$/.test(secret)) {
    throw new Error("DEMO_FUNDER_SECRET must be the distributor secret key (testnet only).");
  }
  const funder = Keypair.fromSecret(secret);
  if (funder.publicKey() !== TESTNET_DEPLOYMENT.distributor) {
    throw new Error("DEMO_FUNDER_SECRET does not match the configured distributor account.");
  }
  return funder;
}

/** AES-256-GCM envelope: iv(12) || tag(16) || ciphertext. */
export function encryptSecret(secret: string, key: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
}

export function decryptSecret(envelope: Buffer, key: Buffer): string {
  if (envelope.length < 28) {
    throw new Error("Stored wallet secret is corrupt.");
  }
  const iv = envelope.subarray(0, 12);
  const tag = envelope.subarray(12, 28);
  const ciphertext = envelope.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

export async function loadUserKeypair(userId: string): Promise<Keypair> {
  const db = getDatabase();
  const rows = await db.select().from(stellarWallets).where(eq(stellarWallets.userId, userId));
  const wallet = rows[0];
  if (!wallet) {
    throw new Error("No Stellar wallet is set up for this account yet.");
  }
  const secret = decryptSecret(Buffer.from(wallet.encryptedSecret), readWalletEncryptionKey());
  return Keypair.fromSecret(secret);
}

function horizon(): Horizon.Server {
  return new Horizon.Server(HORIZON_URL);
}

export function kesdAsset(): Asset {
  return new Asset(TESTNET_DEPLOYMENT.assetCode, TESTNET_DEPLOYMENT.issuer);
}

/** Whole KESD units use 7 decimals on Stellar; the app tracks minor units (2dp). */
export function minorToAssetAmount(amountMinor: bigint): string {
  if (amountMinor <= 0n) {
    throw new Error("Amount must be greater than zero.");
  }
  const whole = amountMinor / 100n;
  const cents = (amountMinor % 100n).toString().padStart(2, "0");
  return `${whole.toString()}.${cents}00000`;
}

/** Parse a Horizon asset balance string to app minor units (floor, integer math). */
export function assetAmountToMinor(amount: string): bigint {
  const [wholePart = "0", fracPart = ""] = amount.split(".");
  const whole = BigInt(wholePart === "" ? "0" : wholePart);
  const cents = BigInt((fracPart + "00").slice(0, 2));
  if (whole < 0n) {
    return 0n;
  }
  return whole * 100n + cents;
}

/** Live liquid KESD (Stellar Asset Contract) balance of a classic account. */
export async function readSacBalanceMinor(publicKey: string): Promise<bigint> {
  const server = horizon();
  const account = await server.loadAccount(publicKey);
  const asset = kesdAsset();
  const line = (account.balances as { asset_code?: string; asset_issuer?: string; balance: string }[]).find(
    (entry) => entry.asset_code === asset.code && entry.asset_issuer === asset.issuer,
  );
  if (!line) {
    return 0n;
  }
  return assetAmountToMinor(line.balance);
}

/** Classic KESD payment signed by `signer` (funder for top-ups, user for cash-outs). */
export async function sendKesdPayment(args: {
  signer: Keypair;
  destination: string;
  amountMinor: bigint;
}): Promise<{ hash: string; ledger: number | null }> {
  const server = horizon();
  const source = await server.loadAccount(args.signer.publicKey());
  const tx = new TransactionBuilder(source, {
    fee: "100",
    networkPassphrase: "Test SDF Network ; September 2015",
  })
    .addOperation(
      Operation.payment({
        destination: args.destination,
        asset: kesdAsset(),
        amount: minorToAssetAmount(args.amountMinor),
      }),
    )
    .setTimeout(60)
    .build();
  tx.sign(args.signer);
  const result = await server.submitTransaction(tx);
  const ledger =
    typeof (result as { ledger?: unknown }).ledger === "number"
      ? ((result as { ledger?: number }).ledger as number)
      : null;
  return { hash: result.hash, ledger };
}

export async function provisionTestnetWallet(userId: string): Promise<string> {
  const db = getDatabase();
  const existing = await db.select().from(stellarWallets).where(eq(stellarWallets.userId, userId));
  if (existing[0]) {
    return existing[0].publicKey;
  }

  const keypair = Keypair.random();
  const publicKey = keypair.publicKey();

  const friendbot = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(publicKey)}`);
  if (!friendbot.ok) {
    throw new Error("Friendbot could not fund the demo wallet. Try again.");
  }

  const server = horizon();
  const asset = new Asset(TESTNET_DEPLOYMENT.assetCode, TESTNET_DEPLOYMENT.issuer);

  const source = await server.loadAccount(publicKey);
  const trustTx = new TransactionBuilder(source, {
    fee: "100",
    networkPassphrase: "Test SDF Network ; September 2015",
  })
    .addOperation(Operation.changeTrust({ asset }))
    .setTimeout(60)
    .build();
  trustTx.sign(keypair);
  await server.submitTransaction(trustTx);

  const funder = readFunderKeypair();
  const funderAccount = await server.loadAccount(funder.publicKey());
  const fundTx = new TransactionBuilder(funderAccount, {
    fee: "100",
    networkPassphrase: "Test SDF Network ; September 2015",
  })
    .addOperation(
      Operation.payment({
        destination: publicKey,
        asset,
        amount: DEMO_FUNDING_KESD,
      }),
    )
    .setTimeout(60)
    .build();
  fundTx.sign(funder);
  await server.submitTransaction(fundTx);

  const now = new Date();
  try {
    await db.insert(stellarWallets).values({
      userId,
      publicKey,
      encryptedSecret: encryptSecret(keypair.secret(), readWalletEncryptionKey()),
      encryptionKeyVersion: 1,
      trustlineStatus: "ACTIVE",
      demoFundedAt: now,
    });
  } catch {
    // A concurrent signup provisioned first; reuse the winning row.
    const winner = await db.select().from(stellarWallets).where(eq(stellarWallets.userId, userId));
    if (!winner[0]) {
      throw new Error("Could not save the demo wallet. Try again.");
    }
    return winner[0].publicKey;
  }
  return publicKey;
}
