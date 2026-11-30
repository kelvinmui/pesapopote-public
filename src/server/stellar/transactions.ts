import { createHash, randomUUID } from "node:crypto";

import { Keypair, Networks, rpc, TransactionBuilder } from "@stellar/stellar-sdk";
import { and, eq, inArray, sql } from "drizzle-orm";

import { Client as PotEngineClient } from "../../generated/stellar/pot-engine/src/index";
import { getDatabase } from "../db/client";
import { activities, blockchainTransactions, pots, savingsRules } from "../db/schema";
import { readServerEnv } from "../config/env";
import { loadUserKeypair } from "./wallets";
import { TESTNET_DEPLOYMENT } from "./testnet";

type Db = ReturnType<typeof getDatabase>;

/**
 * Confirmed-transaction pipeline (architecture §8).
 *
 * State machine: CREATED → SUBMITTED → SUCCESS | FAILED, with UNKNOWN for
 * timeouts, finished later by the reconciler (`pnpm reconcile`).
 *
 * - Operation rows are inserted before contacting Stellar.
 * - The hash is stored immediately after submission.
 * - Cached balances and completed activity change only after confirmation.
 * - The same chain operation ID (sha256 of the DB operation UUID) is reused
 *   on retry, so the contract dedupes uncertain submissions.
 */

export type RequestPayload =
  | { kind: "create_pot" }
  | {
      kind: "deposit";
      amountMinor: string;
      creditSourceMinor: string;
      allocationMinor: string;
      destinationPotId: string | null;
      /** Set for scheduled payday deposits; plain deposits omit it. */
      activityType?: "PAYDAY_DEPOSIT";
    }
  | { kind: "withdraw"; amountMinor: string }
  | {
      kind: "set_rule";
      percentageBps: number;
      active: boolean;
      destinationPotId: string;
    }
  | {
      kind: "toggle_rule";
      ruleId: string;
      percentageBps: number;
      active: boolean;
      destinationPotId: string;
    };

export type ChainOutcome =
  | { outcome: "SUCCESS"; hash: string; ledger: number }
  | { outcome: "FAILED"; hash: string | null; errorCode: string }
  | { outcome: "UNKNOWN"; hash: string };

export type OperationRow = typeof blockchainTransactions.$inferSelect;

const CONFIRM_TIMEOUT_SECONDS = 25;
const POLL_INTERVAL_MS = 2000;

const KIND_TAGS = {
  FLEXIBLE: "Flexible",
  TARGET: "Target",
  LOCKED: "Locked",
} as const;

export function chainOperationId(operationUuid: string): Buffer {
  return createHash("sha256").update(operationUuid).digest();
}

function contractClient(publicKey: string, sign: (xdr: string) => Promise<{ signedTxXdr: string }>) {
  return new PotEngineClient({
    contractId: TESTNET_DEPLOYMENT.potEngineContractId,
    networkPassphrase: Networks.TESTNET,
    rpcUrl: readServerEnv().STELLAR_RPC_URL,
    publicKey,
    signTransaction: sign,
  });
}

export type ChainArgs =
  | {
      method: "create_pot";
      owner: string;
      potId: Buffer;
      kind: "FLEXIBLE" | "TARGET" | "LOCKED";
      targetAmountMinor: bigint | null;
      unlockAtSeconds: number | null;
    }
  | { method: "deposit"; owner: string; potId: Buffer; amountMinor: bigint }
  | { method: "withdraw"; owner: string; potId: Buffer; amountMinor: bigint }
  | {
      method: "set_percentage_rule";
      owner: string;
      destinationPotId: Buffer;
      percentageBps: number;
      active: boolean;
    };

/** Submit a contract call and wait for confirmation (bounded). */
export async function submitChainCall(
  userId: string,
  operationUuid: string,
  args: ChainArgs,
): Promise<ChainOutcome> {
  const keypair = await loadUserKeypair(userId);
  const owner = keypair.publicKey();
  if (args.owner !== owner) {
    throw new Error("chain call owner does not match the custodial wallet");
  }
  const client = contractClient(owner, async (xdr: string) => {
    const built = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
    (built as unknown as { sign: (key: Keypair) => void }).sign(keypair);
    return { signedTxXdr: built.toXDR() };
  });

  const operationId = chainOperationId(operationUuid);
  const options = { timeoutInSeconds: CONFIRM_TIMEOUT_SECONDS };
  let assembled;
  try {
    if (args.method === "create_pot") {
      assembled = await client.create_pot({
        owner,
        pot_id: args.potId,
        kind: { tag: KIND_TAGS[args.kind], values: undefined },
        target_amount_minor: args.targetAmountMinor ?? undefined,
        unlock_at: args.unlockAtSeconds === null ? undefined : BigInt(args.unlockAtSeconds),
        operation_id: operationId,
      }, options);
    } else if (args.method === "deposit") {
      assembled = await client.deposit({
        owner,
        pot_id: args.potId,
        amount_minor: args.amountMinor,
        operation_id: operationId,
      }, options);
    } else if (args.method === "withdraw") {
      assembled = await client.withdraw({
        owner,
        pot_id: args.potId,
        amount_minor: args.amountMinor,
        operation_id: operationId,
      }, options);
    } else if (args.method === "set_percentage_rule") {
      assembled = await client.set_percentage_rule({
        owner,
        destination_pot_id: args.destinationPotId,
        percentage_bps: args.percentageBps,
        active: args.active,
        operation_id: operationId,
      }, options);
    } else {
      throw new Error("unknown chain method");
    }
  } catch (error) {
    // Simulation (or request building) failed before any submission:
    // nothing moved on-chain.
    return { outcome: "FAILED", hash: null, errorCode: contractErrorCode(error) };
  }

  let sent;
  try {
    sent = await assembled.signAndSend();
  } catch (error) {
    // signAndSend throws TransactionStillPending when confirmation exceeds
    // the timeout even though submission may have succeeded.
    const hash = sentHashOf(error);
    if (hash) {
      return { outcome: "UNKNOWN", hash };
    }
    return { outcome: "FAILED", hash: null, errorCode: messageOf(error) };
  }

  const hash = sent.sendTransactionResponse?.hash;
  if (!hash) {
    return { outcome: "FAILED", hash: null, errorCode: "no transaction hash returned" };
  }
  const latest = sent.getTransactionResponse;
  if (latest?.status === "SUCCESS") {
    return { outcome: "SUCCESS", hash, ledger: Number(latest.ledger) };
  }
  if (latest?.status === "FAILED") {
    return { outcome: "FAILED", hash, errorCode: "transaction failed on-chain" };
  }
  return pollConfirmation(hash);
}

function sentHashOf(error: unknown): string | null {
  if (typeof error === "object" && error !== null) {
    const record = error as Record<string, unknown>;
    for (const key of ["transactionHash", "hash"]) {
      if (typeof record[key] === "string") {
        return record[key] as string;
      }
    }
    const sent = record.sentTransaction as Record<string, unknown> | undefined;
    const nested = sent?.sendTransactionResponse as Record<string, unknown> | undefined;
    if (typeof nested?.hash === "string") {
      return nested.hash;
    }
  }
  return null;
}

function messageOf(error: unknown): string {
  if (error instanceof Error) {
    const contract = /Contract(?:Error)?#(\d+)|Error\(Contract, #(\d+)\)/.exec(error.message);
    if (contract) {
      return `contract error ${contract[1] ?? contract[2]}`;
    }
    return error.message.slice(0, 200);
  }
  return "unknown submission failure";
}

function contractErrorCode(error: unknown): string {
  return messageOf(error);
}

/** Independent confirmation check used when signAndSend leaves doubt. */
export async function pollConfirmation(hash: string): Promise<ChainOutcome> {
  const server = new rpc.Server(readServerEnv().STELLAR_RPC_URL, { timeout: 10_000 });
  const deadline = Date.now() + CONFIRM_TIMEOUT_SECONDS * 1000;
  for (;;) {
    const response = await server.getTransaction(hash);
    if (response.status === "SUCCESS") {
      return { outcome: "SUCCESS", hash, ledger: Number(response.ledger) };
    }
    if (response.status === "FAILED") {
      return { outcome: "FAILED", hash, errorCode: "transaction failed on-chain" };
    }
    if (Date.now() > deadline) {
      return { outcome: "UNKNOWN", hash };
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

export async function createOperation(
  db: Db,
  input: {
    operationId?: string;
    idempotencyKey?: string;
    userId: string;
    potId: string | null;
    method: string;
    payload: RequestPayload;
  },
): Promise<OperationRow> {
  const operationId = input.operationId ?? randomUUID();
  const inserted = await db
    .insert(blockchainTransactions)
    .values({
      operationId,
      idempotencyKey: input.idempotencyKey ?? randomUUID(),
      userId: input.userId,
      potId: input.potId,
      method: input.method,
      contractId: TESTNET_DEPLOYMENT.potEngineContractId,
      network: "TESTNET",
      status: "CREATED",
      requestJson: input.payload as unknown as Record<string, unknown>,
    })
    .returning();
  const row = inserted[0];
  if (!row) {
    throw new Error("operation insert failed");
  }
  return row;
}

export async function markSubmitted(db: Db, id: string, hash: string): Promise<void> {
  await db
    .update(blockchainTransactions)
    .set({ status: "SUBMITTED", transactionHash: hash, submittedAt: new Date(), updatedAt: new Date() })
    .where(eq(blockchainTransactions.id, id));
}

export async function markSuccess(db: Db, id: string, ledger: number): Promise<void> {
  await db
    .update(blockchainTransactions)
    .set({ status: "SUCCESS", ledgerSequence: BigInt(ledger), confirmedAt: new Date(), updatedAt: new Date() })
    .where(eq(blockchainTransactions.id, id));
}

export async function markFailed(db: Db, id: string, errorCode: string | null): Promise<void> {
  await db
    .update(blockchainTransactions)
    .set({ status: "FAILED", errorCode, confirmedAt: new Date(), updatedAt: new Date() })
    .where(eq(blockchainTransactions.id, id));
}

export async function markUnknown(db: Db, id: string): Promise<void> {
  await db
    .update(blockchainTransactions)
    .set({ status: "UNKNOWN", updatedAt: new Date() })
    .where(eq(blockchainTransactions.id, id));
}

/**
 * Reconcile interrupted submissions: SUBMITTED/UNKNOWN rows are re-checked
 * against the network. SUCCESS rows replay their stored projection
 * idempotently; FAILED rows only update status. CREATED rows older than an
 * hour never reached the network and expire as FAILED.
 */
export async function reconcilePendingOperations(): Promise<{
  checked: number;
  confirmed: number;
  failed: number;
  stillUnknown: number;
}> {
  const db = getDatabase();
  const pending = await db
    .select()
    .from(blockchainTransactions)
    .where(inArray(blockchainTransactions.status, ["SUBMITTED", "UNKNOWN"]));
  const stale = await db
    .select()
    .from(blockchainTransactions)
    .where(eq(blockchainTransactions.status, "CREATED"));

  const summary = { checked: 0, confirmed: 0, failed: 0, stillUnknown: 0 };
  const hourAgo = Date.now() - 60 * 60 * 1000;
  for (const row of stale) {
    if (new Date(row.createdAt).getTime() < hourAgo) {
      await markFailed(db, row.id, "expired before submission");
      summary.failed += 1;
    }
  }

  for (const row of pending) {
    summary.checked += 1;
    if (!row.transactionHash) {
      await markFailed(db, row.id, "submitted without a hash");
      summary.failed += 1;
      continue;
    }
    const outcome = await pollConfirmation(row.transactionHash);
    if (outcome.outcome === "SUCCESS") {
      try {
        await db.transaction(async (tx) => {
          const inner = tx as unknown as Db;
          await projectConfirmedOperation(inner, row);
          await markSuccess(inner, row.id, outcome.ledger);
        });
        summary.confirmed += 1;
      } catch (error) {
        process.stderr.write(
          `reconcile: projection failed for ${row.id}: ${error instanceof Error ? error.message : String(error)}\n`,
        );
        summary.stillUnknown += 1;
      }
    } else if (outcome.outcome === "FAILED") {
      await markFailed(db, row.id, outcome.errorCode);
      summary.failed += 1;
    } else {
      summary.stillUnknown += 1;
    }
  }
  return summary;
}

/**
 * Apply a confirmed operation's stored projection. Idempotent: if an
 * activity already references this operation, the projection is skipped.
 * Balance-changing projections live here and in the request flow only.
 */
export async function projectConfirmedOperation(tx: Db, op: OperationRow): Promise<void> {
  const db = tx;
  const existing = await db
    .select({ id: activities.id })
    .from(activities)
    .where(eq(activities.blockchainTransactionId, op.id))
    .limit(1);
  if (existing[0]) {
    return;
  }
  const payload = op.requestJson as unknown as RequestPayload;
  const now = new Date();

  if (payload.kind === "create_pot") {
    if (!op.potId) {
      throw new Error("create_pot projection missing pot");
    }
    await db.insert(activities).values({
      userId: op.userId,
      potId: op.potId,
      type: "POT_CREATED",
      amountMinor: null,
      status: "COMPLETED",
      blockchainTransactionId: op.id,
      occurredAt: now,
    });
    return;
  }

  if (payload.kind === "deposit") {
    if (!op.potId) {
      throw new Error("deposit projection missing pot");
    }
    if (payload.destinationPotId && payload.allocationMinor !== "0") {
      await db
        .update(pots)
        .set({
          cachedBalanceMinor: sql`${pots.cachedBalanceMinor} + ${payload.allocationMinor}`,
          updatedAt: now,
        })
        .where(eq(pots.id, payload.destinationPotId));
      await db.insert(activities).values({
        userId: op.userId,
        potId: payload.destinationPotId,
        relatedPotId: op.potId,
        type: "AUTO_ALLOCATION",
        amountMinor: BigInt(payload.allocationMinor),
        status: "COMPLETED",
        blockchainTransactionId: op.id,
        occurredAt: now,
      });
    }
    await db
      .update(pots)
      .set({
        cachedBalanceMinor: sql`${pots.cachedBalanceMinor} + ${payload.creditSourceMinor}`,
        updatedAt: now,
      })
      .where(eq(pots.id, op.potId));
    await db.insert(activities).values({
      userId: op.userId,
      potId: op.potId,
      relatedPotId: payload.destinationPotId,
      type: payload.activityType ?? "DEPOSIT",
      amountMinor: BigInt(payload.creditSourceMinor),
      status: "COMPLETED",
      blockchainTransactionId: op.id,
      occurredAt: now,
    });
    return;
  }

  if (payload.kind === "withdraw") {
    if (!op.potId) {
      throw new Error("withdraw projection missing pot");
    }
    await db
      .update(pots)
      .set({
        cachedBalanceMinor: sql`${pots.cachedBalanceMinor} - ${payload.amountMinor}`,
        updatedAt: now,
      })
      .where(eq(pots.id, op.potId));
    await db.insert(activities).values({
      userId: op.userId,
      potId: op.potId,
      type: "WITHDRAWAL",
      amountMinor: BigInt(payload.amountMinor),
      status: "COMPLETED",
      blockchainTransactionId: op.id,
      occurredAt: now,
    });
    return;
  }

  if (payload.kind === "set_rule") {
    const inserted = await db
      .insert(savingsRules)
      .values({
        userId: op.userId,
        type: "PERCENTAGE",
        destinationPotId: payload.destinationPotId,
        percentageBps: payload.percentageBps,
        active: payload.active,
      })
      .returning();
    const rule = inserted[0];
    if (!rule) {
      throw new Error("rule insert failed");
    }
    await db.insert(activities).values({
      userId: op.userId,
      potId: payload.destinationPotId,
      type: payload.active ? "RULE_CREATED" : "RULE_DISABLED",
      amountMinor: null,
      status: "COMPLETED",
      blockchainTransactionId: op.id,
      occurredAt: now,
    });
    return;
  }

  if (payload.kind === "toggle_rule") {
    await db
      .update(savingsRules)
      .set({ active: payload.active, updatedAt: now })
      .where(eq(savingsRules.id, payload.ruleId));
    await db.insert(activities).values({
      userId: op.userId,
      potId: payload.destinationPotId,
      type: payload.active ? "RULE_CREATED" : "RULE_DISABLED",
      amountMinor: null,
      status: "COMPLETED",
      blockchainTransactionId: op.id,
      occurredAt: now,
    });
    return;
  }
}

export async function activityTransaction(
  db: Db,
  blockchainTransactionId: string | null,
): Promise<{ hash: string; contractId: string } | null> {
  if (!blockchainTransactionId) {
    return null;
  }
  const rows = await db
    .select({ hash: blockchainTransactions.transactionHash, contractId: blockchainTransactions.contractId })
    .from(blockchainTransactions)
    .where(
      and(
        eq(blockchainTransactions.id, blockchainTransactionId),
        eq(blockchainTransactions.status, "SUCCESS"),
      ),
    )
    .limit(1);
  const row = rows[0];
  return row?.hash ? { hash: row.hash, contractId: row.contractId } : null;
}
