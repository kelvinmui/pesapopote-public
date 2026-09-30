import { randomBytes, randomUUID } from "node:crypto";

process.loadEnvFile(".env.local");

export {};

const { Client } = await import("../src/generated/stellar/pot-engine/src/index.js");
const sdk = await import("@stellar/stellar-sdk");
const { getDatabase } = await import("../src/server/db/client.js");
const { closeDatabase } = await import("../src/server/db/client.js");
const { provisionTestnetWallet } = await import("../src/server/stellar/wallets.js");
const { TESTNET_DEPLOYMENT } = await import("../src/server/stellar/testnet.js");
const { users } = await import("../src/server/db/schema.js");
const { eq } = await import("drizzle-orm");

/**
 * Live contract smoke test (Testnet, throwaway user).
 *
 * Proves the generated client + custodial signing path end to end:
 * provision wallet -> create_pot -> set_percentage_rule -> deposit (split)
 * -> withdraw -> balances. Prints real transaction hashes.
 *
 * Usage: pnpm smoke:contract
 */

const RPC_URL = process.env.STELLAR_RPC_URL ?? "https://soroban-testnet.stellar.org";

try {
  const db = getDatabase();
  const inserted = await db
    .insert(users)
    .values({ phoneE164: `+254700${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`, firstName: "Smoke" })
    .returning();
  const user = inserted[0];
  if (!user) {
    throw new Error("user insert failed");
  }

  const stellarPublicKey = await provisionTestnetWallet(user.id);
  process.stdout.write(`wallet: ${stellarPublicKey}\n`);

  const secret = (await import("../src/server/stellar/wallets.js")).decryptSecret;
  const { readWalletEncryptionKey } = await import("../src/server/stellar/wallets.js");
  const { stellarWallets } = await import("../src/server/db/schema.js");
  const rows = await db.select().from(stellarWallets).where(eq(stellarWallets.userId, user.id));
  const keypair = sdk.Keypair.fromSecret(
    secret(Buffer.from(rows[0]?.encryptedSecret ?? Buffer.alloc(0)), readWalletEncryptionKey()),
  );

  const client = new Client({
    contractId: TESTNET_DEPLOYMENT.potEngineContractId,
    networkPassphrase: sdk.Networks.TESTNET,
    rpcUrl: RPC_URL,
    publicKey: keypair.publicKey(),
    signTransaction: async (xdr: string) => {
      const built = sdk.TransactionBuilder.fromXDR(xdr, sdk.Networks.TESTNET);
      if (typeof (built as unknown as { sign?: unknown }).sign === "function") {
        (built as unknown as { sign: (k: unknown) => void }).sign(keypair);
      }
      return { signedTxXdr: built.toXDR() };
    },
  });

function stringify(value: unknown): string {
  return JSON.stringify(value, (_key, entry) =>
    typeof entry === "bigint" ? `${entry.toString()}n` : (entry as unknown),
  );
}

  async function send<T>(label: string, built: { signAndSend: () => Promise<T> }): Promise<T> {
    const result = await built.signAndSend();
    const record = result as unknown as Record<string, unknown>;
    const hash = record.hash ?? record.transactionHash ?? "unknown-hash";
    process.stdout.write(`${label}: hash=${hash}\n`);
    return result;
  }

  const potId = randomBytes(32);
  const op = () => randomBytes(32);
  const destId = randomBytes(32);

  await send("create source", await client.create_pot({
    owner: keypair.publicKey(), pot_id: potId,
    kind: { tag: "Flexible", values: undefined },
    target_amount_minor: undefined, unlock_at: undefined, operation_id: op(),
  }));
  await send("create dest", await client.create_pot({
    owner: keypair.publicKey(), pot_id: destId,
    kind: { tag: "Flexible", values: undefined },
    target_amount_minor: undefined, unlock_at: undefined, operation_id: op(),
  }));
  await send("set rule 10%", await client.set_percentage_rule({
    owner: keypair.publicKey(), destination_pot_id: destId,
    percentage_bps: 1000, active: true, operation_id: op(),
  }));
  const deposit = await send("deposit 20000 minor", await client.deposit({
    owner: keypair.publicKey(), pot_id: potId, amount_minor: BigInt(2_000_000), operation_id: op(),
  }));
  process.stdout.write(`deposit returned source balance=${stringify(deposit)}\n`);

  const source = await client.get_pot({ pot_id: potId });
  const dest = await client.get_pot({ pot_id: destId });
  process.stdout.write(`source=${stringify(source.result)} dest=${stringify(dest.result)}\n`);

  await send("withdraw", await client.withdraw({
    owner: keypair.publicKey(), pot_id: potId, amount_minor: BigInt(200_000), operation_id: op(),
  }));

  await db.delete(users).where(eq(users.id, user.id));
  process.stdout.write(`smoke user ${user.id} removed\n`);
  await closeDatabase();
} catch (error) {
  const message = error instanceof Error ? `${error.message}\n${error.stack ?? ""}` : String(error);
  process.stderr.write(`smoke:contract failed: ${message}\n`);
  try {
    const { closeDatabase } = await import("../src/server/db/client.js");
    await closeDatabase();
  } catch {
    // ignore
  }
  process.exit(1);
}
void randomUUID;
