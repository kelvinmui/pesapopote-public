import { createHash, randomUUID } from "node:crypto";

process.loadEnvFile(".env.local");

export {};

const { getDatabase, closeDatabase } = await import("../../src/server/db/client.js");
const { users, pots, savingsRules, activities, blockchainTransactions } = await import(
  "../../src/server/db/schema.js"
);
const { provisionTestnetWallet, loadUserKeypair, readFunderKeypair } = await import(
  "../../src/server/stellar/wallets.js"
);
const {
  createOperation,
  submitChainCall,
  markSubmitted,
  markSuccess,
  markFailed,
  projectConfirmedOperation,
} = await import("../../src/server/stellar/transactions.js");
const { nairobiDateToUtc } = await import("../../src/domain/pots.js");
const { eq } = await import("drizzle-orm");
const { Asset, Horizon, Operation, TransactionBuilder } = await import("@stellar/stellar-sdk");

/**
 * Mary demo seed with REAL Testnet transactions.
 *
 * Resets Mary's pots/rules/activity (keeping her user + wallet for
 * Friendbot-friendliness), tops up her KESD, then replays the spec demo:
 * Emergency Fund 32,000 / Laptop 47,500 of 150,000 (32%) / locked School
 * Fees 47,000 + an active 10% rule. Every balance is confirmed on-chain;
 * every hash is printed (no fixtures, no invented hashes).
 *
 * Usage: pnpm api:seed
 */

const MARY_PHONE = "+254712345678";
const HORIZON_URL = "https://horizon-testnet.stellar.org";
const PASSPHRASE = "Test SDF Network ; September 2015";

type Db = ReturnType<typeof getDatabase>;

async function kesdBalance(publicKey: string): Promise<number> {
  const server = new Horizon.Server(HORIZON_URL);
  const account = await server.loadAccount(publicKey);
  const line = (account.balances as { asset_code?: string; balance: string }[]).find(
    (entry) => entry.asset_code === "KESD",
  );
  return line ? Math.floor(Number(line.balance)) : 0;
}

async function topUpKESD(publicKey: string, targetKesd: number): Promise<void> {
  const current = await kesdBalance(publicKey);
  if (current >= targetKesd) {
    process.stdout.write(`Mary KESD balance ${current} (target ${targetKesd}); no top-up needed\n`);
    return;
  }
  const amount = String(targetKesd - current);
  const server = new Horizon.Server(HORIZON_URL);
  const funder = readFunderKeypair();
  const issuer = (await import("../../src/server/stellar/testnet.js")).TESTNET_DEPLOYMENT.issuer;
  const asset = new Asset("KESD", issuer);
  const source = await server.loadAccount(funder.publicKey());
  const tx = new TransactionBuilder(source, { fee: "100", networkPassphrase: PASSPHRASE })
    .addOperation(Operation.payment({ destination: publicKey, asset, amount }))
    .setTimeout(60)
    .build();
  tx.sign(funder);
  await server.submitTransaction(tx);
  process.stdout.write(`topped up Mary with ${amount} KESD\n`);
}

async function submit(
  db: Db,
  op: Parameters<typeof projectConfirmedOperation>[1],
  userId: string,
  args: Parameters<typeof submitChainCall>[2],
  label: string,
): Promise<string> {
  const outcome = await submitChainCall(userId, op.operationId, args);
  if (outcome.outcome === "SUCCESS") {
    await markSubmitted(db, op.id, outcome.hash);
    await db.transaction(async (tx) => {
      const inner = tx as unknown as Db;
      await projectConfirmedOperation(inner, { ...op, status: "SUBMITTED" as const, transactionHash: outcome.hash });
      await markSuccess(inner, op.id, outcome.ledger);
    });
    process.stdout.write(`${label}: hash=${outcome.hash} ledger=${outcome.ledger}\n`);
    return outcome.hash;
  }
  await markFailed(db, op.id, outcome.outcome === "FAILED" ? outcome.errorCode : "unknown");
  throw new Error(`${label} failed: ${outcome.outcome} ${outcome.outcome === "FAILED" ? outcome.errorCode : outcome.hash}`);
}

try {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required.");
  }
  const db = getDatabase();

  const existingUser = await db.select().from(users).where(eq(users.phoneE164, MARY_PHONE)).limit(1);
  let user = existingUser[0];
  if (!user) {
    const inserted = await db
      .insert(users)
      .values({ phoneE164: MARY_PHONE, firstName: "Mary", lastName: null })
      .returning();
    user = inserted[0];
    if (!user) {
      throw new Error("Mary insert failed");
    }
  }
  const mary = user;

  await provisionTestnetWallet(mary.id);
  const owner = (await loadUserKeypair(mary.id)).publicKey();
  process.stdout.write(`Mary wallet: ${owner}\n`);

  await topUpKESD(owner, 200_000);

  // Reset demo state (user + wallet survive).
  const maryPots = await db.select().from(pots).where(eq(pots.userId, mary.id));
  for (const pot of maryPots) {
    await db.delete(pots).where(eq(pots.id, pot.id));
  }
  const maryRules = await db.select().from(savingsRules).where(eq(savingsRules.userId, mary.id));
  for (const rule of maryRules) {
    await db.delete(savingsRules).where(eq(savingsRules.id, rule.id));
  }
  await db.delete(activities).where(eq(activities.userId, mary.id));
  const maryOps = await db.select().from(blockchainTransactions).where(eq(blockchainTransactions.userId, mary.id));
  for (const op of maryOps) {
    await db.delete(blockchainTransactions).where(eq(blockchainTransactions.id, op.id));
  }

  async function createPot(input: {
    name: string;
    type: "FLEXIBLE" | "TARGET" | "LOCKED";
    targetMinor: bigint | null;
    targetDate: string | null;
    unlockAt: Date | null;
  }) {
    const id = randomUUID();
    const chainKey = createHash("sha256").update(id).digest();
    await db.insert(pots).values({
      id,
      chainKey,
      userId: mary.id,
      name: input.name,
      type: input.type,
      targetAmountMinor: input.targetMinor,
      targetDate: input.targetDate,
      unlockAt: input.unlockAt,
      cachedBalanceMinor: 0n,
      status: "ACTIVE",
    });
    const op = await createOperation(db, {
      userId: mary.id,
      potId: id,
      method: "create_pot",
      payload: { kind: "create_pot" },
    });
    await submit(db, op, mary.id, {
      method: "create_pot",
      owner,
      potId: Buffer.from(chainKey),
      kind: input.type,
      targetAmountMinor: input.targetMinor,
      unlockAtSeconds: input.unlockAt ? Math.floor(input.unlockAt.getTime() / 1000) : null,
    }, `create ${input.name}`);
    return { id, chainKey };
  }

  async function deposit(potId: string, chainKey: Buffer, amountMinor: bigint, label: string) {
    const op = await createOperation(db, {
      userId: mary.id,
      potId,
      method: "deposit",
      payload: {
        kind: "deposit",
        amountMinor: amountMinor.toString(),
        creditSourceMinor: amountMinor.toString(),
        allocationMinor: "0",
        destinationPotId: null,
      },
    });
    await submit(db, op, mary.id, {
      method: "deposit",
      owner,
      potId: chainKey,
      amountMinor,
    }, label);
  }

  // Fund BEFORE creating the rule so no allocation splits the demo amounts.
  const emergency = await createPot({ name: "Emergency Fund", type: "FLEXIBLE", targetMinor: null, targetDate: null, unlockAt: null });
  const laptop = await createPot({ name: "Laptop", type: "TARGET", targetMinor: 15_000_000n, targetDate: "2027-03-15", unlockAt: null });
  const school = await createPot({
    name: "School Fees",
    type: "LOCKED",
    targetMinor: null,
    targetDate: null,
    unlockAt: nairobiDateToUtc("2027-01-05"),
  });

  await deposit(emergency.id, Buffer.from(emergency.chainKey), 3_200_000n, "fund Emergency 32,000");
  await deposit(laptop.id, Buffer.from(laptop.chainKey), 4_750_000n, "fund Laptop 47,500");
  await deposit(school.id, Buffer.from(school.chainKey), 4_700_000n, "fund School Fees 47,000");

  const ruleOp = await createOperation(db, {
    userId: mary.id,
    potId: emergency.id,
    method: "set_percentage_rule",
    payload: { kind: "set_rule", percentageBps: 1_000, active: true, destinationPotId: emergency.id },
  });
  await submit(db, ruleOp, mary.id, {
    method: "set_percentage_rule",
    owner,
    destinationPotId: Buffer.from(emergency.chainKey),
    percentageBps: 1_000,
    active: true,
  }, "activate 10% rule");

  const totals = await db.select().from(pots).where(eq(pots.userId, mary.id));
  const total = totals.reduce((sum, row) => sum + BigInt(row.cachedBalanceMinor), 0n);
  process.stdout.write(
    `Mary demo ready: ${totals.map((row) => `${row.name}=${row.cachedBalanceMinor}`).join(", ")} total=${total}\n`,
  );
  await closeDatabase();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`seed-demo failed: ${message}\n`);
  try {
    const { closeDatabase } = await import("../../src/server/db/client.js");
    await closeDatabase();
  } catch {
    // ignore cleanup errors
  }
  process.exit(1);
}
