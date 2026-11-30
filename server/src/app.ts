import { createHash, randomUUID } from "node:crypto";

import cors from "@fastify/cors";
import { and, desc, eq, inArray } from "drizzle-orm";
import Fastify, { type FastifyInstance } from "fastify";
import { z } from "zod";

import { createSession, normalizePhone, readDevOtp, resolveSessionUserId } from "./auth";
import { messageOf, sendError, type ErrorCode } from "./errors";
import {
  calculatePercentageAllocation,
  parseKesToMinorUnits,
} from "../../src/domain/money";
import {
  amountRemainingMinor,
  assertFutureUnlockDate,
  isGoalReached,
  isPotLocked,
  nairobiDateToUtc,
  targetProgressPercent,
  type PotType,
} from "../../src/domain/pots";
import {
  assertValidPercentageBps,
  describePaydayRule,
  describePercentageRule,
} from "../../src/domain/rules";
import { nairobiMonthDay, streakWeeks } from "../../src/domain/schedule";
import { parseTargetDate, weeklyPace } from "../../src/domain/pacing";
import { getDatabase } from "../../src/server/db/client";
import {
  activities,
  blockchainTransactions,
  pots,
  savingsRules,
  users,
} from "../../src/server/db/schema";
import { checkStellarTestnetConnectivity } from "../../src/server/stellar/network";
import {
  activityTransaction,
  createOperation,
  markFailed,
  markSubmitted,
  markSuccess,
  markUnknown,
  projectConfirmedOperation,
  submitChainCall,
  type ChainOutcome,
} from "../../src/server/stellar/transactions";
import {
  loadUserKeypair,
  provisionTestnetWallet,
  readFunderKeypair,
  readSacBalanceMinor,
  sendKesdPayment,
} from "../../src/server/stellar/wallets";
import { TESTNET_DEPLOYMENT } from "../../src/server/stellar/testnet";

type Db = ReturnType<typeof getDatabase>;

/** Allocation semantic (architecture §7.4): the rule split is deducted from the
 * funding amount. KES 20,000 into Laptop with a 10% Emergency rule credits
 * KES 18,000 to Laptop and KES 2,000 to Emergency, atomically. Fractional-cent
 * remainders stay in the source Pot. Allocations never recurse. */
const IDEMPOTENCY_TTL_MS = 10 * 60 * 1_000;
const idempotencyStore = new Map<string, { status: number; body: unknown; at: number }>();

function idempotencyHit(userId: string, key: string) {
  const hit = idempotencyStore.get(`${userId}:${key}`);
  if (!hit) {
    return null;
  }
  if (Date.now() - hit.at > IDEMPOTENCY_TTL_MS) {
    idempotencyStore.delete(`${userId}:${key}`);
    return null;
  }
  return hit;
}

function idempotencySave(userId: string, key: string, status: number, body: unknown) {
  idempotencyStore.set(`${userId}:${key}`, { status, body, at: Date.now() });
}

const phoneBody = z.object({ phone: z.string().min(3).max(32) });
const verifyBody = z.object({
  phone: z.string().min(3).max(32),
  code: z.string().min(3).max(32),
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().max(60).optional(),
});
const createPotBody = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(["FLEXIBLE", "TARGET", "LOCKED"]),
  targetAmount: z.string().trim().min(1).max(32).optional(),
  targetDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  unlockDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
const moneyBody = z.object({ amount: z.string().trim().min(1).max(32) });
const createRuleBody = z.object({
  percentageBps: z.number(),
  destinationPotId: z.string().uuid(),
});
const createPaydayRuleBody = z.object({
  kind: z.literal("PAYDAY"),
  amount: z.string().trim().min(1).max(32),
  dayOfMonth: z.number().int().min(1).max(28),
  destinationPotId: z.string().uuid(),
});
const toggleRuleBody = z.object({ active: z.boolean() });

/** Classic (non-contract) KESD payment with verifiable on-chain evidence. */
async function recordClassicPayment(
  db: Db,
  args: {
    userId: string;
    method: "topup" | "cashout";
    activityType: "TOP_UP" | "CASH_OUT";
    amountMinor: bigint;
    hash: string;
    ledger: number | null;
  },
) {
  const now = new Date();
  const insertedTx = await db
    .insert(blockchainTransactions)
    .values({
      operationId: randomUUID(),
      idempotencyKey: randomUUID(),
      userId: args.userId,
      potId: null,
      method: args.method,
      requestJson: { amountMinor: args.amountMinor.toString() },
      contractId: TESTNET_DEPLOYMENT.sacContractId,
      network: "TESTNET",
      status: "SUCCESS",
      transactionHash: args.hash,
      ledgerSequence: args.ledger === null ? null : BigInt(args.ledger),
      submittedAt: now,
      confirmedAt: now,
    })
    .returning();
  const txRow = insertedTx[0];
  if (!txRow) {
    throw new Error("Could not record the payment.");
  }
  const insertedActivity = await db
    .insert(activities)
    .values({
      userId: args.userId,
      potId: null,
      type: args.activityType,
      amountMinor: args.amountMinor,
      status: "COMPLETED",
      blockchainTransactionId: txRow.id,
      occurredAt: now,
    })
    .returning();
  const activityRow = insertedActivity[0];
  if (!activityRow) {
    throw new Error("Could not record the activity.");
  }
  return { txRow, activityRow };
}

type PotRow = typeof pots.$inferSelect;
type ActivityRow = typeof activities.$inferSelect;

function serializePot(row: PotRow, now: Date) {
  const balance = BigInt(row.cachedBalanceMinor);
  const target =
    row.targetAmountMinor === null ? null : BigInt(row.targetAmountMinor);
  const unlockAt = row.unlockAt ? new Date(row.unlockAt) : null;
  const remaining = target === null ? null : amountRemainingMinor(balance, target);
  let pacing: { weeklyMinor: string; weeksLeft: number } | null = null;
  if (row.type === "TARGET" && remaining !== null && remaining > 0n) {
    const due = parseTargetDate(row.targetDate);
    if (due) {
      const pace = weeklyPace(remaining, due, now);
      if (pace) {
        pacing = { weeklyMinor: pace.weeklyMinor.toString(), weeksLeft: pace.weeksLeft };
      }
    }
  }
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    targetAmountMinor: target === null ? null : target.toString(),
    targetDate: row.targetDate,
    unlockAt: unlockAt?.toISOString() ?? null,
    balanceMinor: balance.toString(),
    status: row.status,
    locked: isPotLocked(row.type as PotType, unlockAt, now),
    progress: target === null ? null : targetProgressPercent(balance, target),
    remainingMinor: remaining === null ? null : remaining.toString(),
    goalReached: isGoalReached(balance, target),
    pacing,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

function serializeActivity(
  row: ActivityRow,
  potNames: Map<string, string>,
  hashes: Map<string, string> = new Map(),
) {
  return {
    id: row.id,
    type: row.type,
    amountMinor: row.amountMinor === null ? null : BigInt(row.amountMinor).toString(),
    status: row.status,
    potId: row.potId,
    potName: row.potId ? (potNames.get(row.potId) ?? null) : null,
    relatedPotId: row.relatedPotId,
    relatedPotName: row.relatedPotId ? (potNames.get(row.relatedPotId) ?? null) : null,
    transactionHash: row.blockchainTransactionId
      ? (hashes.get(row.blockchainTransactionId) ?? null)
      : null,
    occurredAt: new Date(row.occurredAt).toISOString(),
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

async function successHashesFor(db: Db, transactionIds: (string | null)[]): Promise<Map<string, string>> {
  const ids = [...new Set(transactionIds.filter((id): id is string => id !== null))];
  const map = new Map<string, string>();
  if (ids.length === 0) {
    return map;
  }
  const rows = await db
    .select({ id: blockchainTransactions.id, hash: blockchainTransactions.transactionHash })
    .from(blockchainTransactions)
    .where(inArray(blockchainTransactions.id, ids));
  for (const row of rows) {
    if (row.hash) {
      map.set(row.id, row.hash);
    }
  }
  return map;
}

/** Start of the current calendar month in Africa/Nairobi (UTC+3, no DST). */
function nairobiMonthStart(now: Date): Date {
  const offset = 3 * 60 * 60 * 1_000;
  const nairobi = new Date(now.getTime() + offset);
  return new Date(Date.UTC(nairobi.getUTCFullYear(), nairobi.getUTCMonth(), 1) - offset);
}

function processingReply(reply: Parameters<typeof sendError>[0], message: string) {
  return reply.status(202).send({
    processing: true,
    message,
  });
}

function outcomeToHttp(outcome: ChainOutcome): { status: "failed"; code: "INSUFFICIENT" | "LOCKED" | "UNAVAILABLE"; message: string } | null {
  if (outcome.outcome !== "FAILED") {
    return null;
  }
  const detail = outcome.errorCode.toLowerCase();
  if (
    detail.includes("insufficientbalance") ||
    detail.includes("not sufficient to spend") ||
    detail.includes("allowed range") ||
    detail.includes("underfunded")
  ) {
    return { status: "failed", code: "INSUFFICIENT", message: "That amount is more than the available demo balance." };
  }
  if (detail.includes("potlocked")) {
    return { status: "failed", code: "LOCKED", message: "The pot is locked." };
  }
  return null;
}

async function potNameMap(db: Db, userId: string) {
  const rows = await db.select().from(pots).where(eq(pots.userId, userId));
  return new Map(rows.map((row) => [row.id, row.name] as const));
}

type RuleRow = typeof savingsRules.$inferSelect;

/** DB `type` FIXED is the payday rule; the API calls it `kind: "PAYDAY"`. */
function serializeRule(row: RuleRow, destinationName: string) {
  const payday = row.type === "FIXED";
  return {
    id: row.id,
    type: row.type,
    kind: payday ? ("PAYDAY" as const) : ("PERCENTAGE" as const),
    percentageBps: row.percentageBps,
    amountMinor: row.fixedAmountMinor === null ? null : BigInt(row.fixedAmountMinor).toString(),
    dayOfMonth: row.dayOfMonth,
    destinationPotId: row.destinationPotId,
    destinationName,
    active: row.active,
    description:
      payday && row.fixedAmountMinor !== null && row.dayOfMonth !== null
        ? describePaydayRule(BigInt(row.fixedAmountMinor), row.dayOfMonth, destinationName)
        : row.percentageBps !== null
          ? describePercentageRule(row.percentageBps, destinationName)
          : "Savings rule",
  };
}

/**
 * A payday rule first runs on the next occurrence of its day: when it is
 * created or switched on after that day this month, this month counts as done.
 */
function paydayStartMarker(dayOfMonth: number, previous: string | null, now: Date): string | null {
  const { month, day } = nairobiMonthDay(now);
  return day > dayOfMonth ? month : previous;
}

type RouteResult = { status: number; body: unknown };

function fail(status: number, code: ErrorCode, message: string): RouteResult {
  return { status, body: { error: { code, message } } };
}

/**
 * Move money from the user's wallet into one of their pots. This is the only
 * deposit path: POST /v1/pots/:id/deposits and the payday scheduler both call
 * it. 200 = confirmed, 202 = submitted but not yet confirmed (the reconciler
 * finishes it), anything else = nothing was recorded as moved.
 */
export async function depositToPot(
  db: Db,
  userId: string,
  potId: string,
  amountMinor: bigint,
  activityType?: "PAYDAY_DEPOSIT",
): Promise<RouteResult> {
  const potRows = await db
    .select()
    .from(pots)
    .where(and(eq(pots.id, potId), eq(pots.userId, userId)))
    .limit(1);
  const pot = potRows[0];
  if (!pot || pot.status !== "ACTIVE") {
    return fail(404, "NOT_FOUND", "That pot was not found.");
  }
  const ruleRows = await db
    .select()
    .from(savingsRules)
    .where(and(eq(savingsRules.userId, userId), eq(savingsRules.active, true), eq(savingsRules.type, "PERCENTAGE")))
    .limit(1);
  const rule = ruleRows[0];
  let creditSource = amountMinor;
  let allocation: { destinationId: string; allocationMinor: bigint } | null = null;
  if (rule && rule.percentageBps !== null) {
    if (rule.destinationPotId !== pot.id) {
      const destRows = await db
        .select()
        .from(pots)
        .where(and(eq(pots.id, rule.destinationPotId), eq(pots.userId, userId)))
        .limit(1);
      const dest = destRows[0];
      if (!dest || dest.status !== "ACTIVE") {
        return fail(
          400,
          "VALIDATION",
          "The savings-rule destination is no longer available. Update the rule and try again.",
        );
      }
      const split = calculatePercentageAllocation(amountMinor, rule.percentageBps);
      if (split.allocationMinor > 0n) {
        creditSource = split.remainderMinor;
        allocation = { destinationId: dest.id, allocationMinor: split.allocationMinor };
      }
    }
  }

  let ownerKey: string;
  try {
    ownerKey = (await loadUserKeypair(userId)).publicKey();
  } catch (error) {
    return fail(503, "UNAVAILABLE", messageOf(error, "Demo wallet is not ready."));
  }
  const op = await createOperation(db, {
    userId,
    potId: pot.id,
    method: "deposit",
    payload: {
      kind: "deposit",
      amountMinor: amountMinor.toString(),
      creditSourceMinor: creditSource.toString(),
      allocationMinor: allocation ? allocation.allocationMinor.toString() : "0",
      destinationPotId: allocation ? allocation.destinationId : null,
      ...(activityType ? { activityType } : {}),
    },
  });
  const outcome = await submitChainCall(userId, op.operationId, {
    method: "deposit",
    owner: ownerKey,
    potId: Buffer.from(pot.chainKey),
    amountMinor,
  });

  if (outcome.outcome === "SUCCESS") {
    await markSubmitted(db, op.id, outcome.hash);
    await db.transaction(async (tx) => {
      const inner = tx as unknown as Db;
      await projectConfirmedOperation(inner, { ...op, status: "SUBMITTED", transactionHash: outcome.hash });
      await markSuccess(inner, op.id, outcome.ledger);
    });
    const refreshed = await db.select().from(pots).where(eq(pots.userId, userId));
    const now = new Date();
    const updatedSource = refreshed.find((row) => row.id === pot.id);
    const updatedDest = allocation
      ? (refreshed.find((row) => row.id === allocation.destinationId) ?? null)
      : null;
    return {
      status: 200,
      body: {
        pot: updatedSource ? serializePot(updatedSource, now) : null,
        destinationPot: updatedDest ? serializePot(updatedDest, now) : null,
        allocationMinor: allocation ? allocation.allocationMinor.toString() : "0",
        transactionHash: outcome.hash,
      },
    };
  }
  if (outcome.outcome === "UNKNOWN") {
    await markSubmitted(db, op.id, outcome.hash);
    await markUnknown(db, op.id);
    return {
      status: 202,
      body: {
        processing: true,
        message: "Still processing — your balance will update once confirmed. Check Activity shortly.",
      },
    };
  }
  await markFailed(db, op.id, outcome.errorCode);
  const mapped = outcomeToHttp(outcome);
  if (mapped) {
    const status = mapped.code === "INSUFFICIENT" ? 400 : mapped.code === "LOCKED" ? 423 : 503;
    return fail(status, mapped.code, mapped.message);
  }
  return fail(503, "UNAVAILABLE", `We couldn't add your money (${outcome.errorCode}). No money moved. Please try again.`);
}

export function buildApp(): FastifyInstance {
  const app = Fastify({ logger: false });
  void app.register(cors, { origin: true });

  function userIdFrom(request: {
    headers: Record<string, string | string[] | undefined>;
  }): string | null {
    const header = request.headers.authorization;
    const value = Array.isArray(header) ? header[0] : header;
    return resolveSessionUserId(value);
  }

  app.get("/health", async () => {
    let db: "up" | "down" = "down";
    try {
      const database = getDatabase();
      await database.select({ id: users.id }).from(users).limit(1);
      db = "up";
    } catch {
      db = "down";
    }
    try {
      const stellar = await checkStellarTestnetConnectivity();
      return { status: "ok", db, stellar };
    } catch (error) {
      return { status: "ok", db, stellar: { error: messageOf(error, "unreachable") } };
    }
  });

  app.post("/v1/auth/otp/request", async (request, reply) => {
    const parsed = phoneBody.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, 400, "VALIDATION", "Enter a valid phone number.");
    }
    let phone: string;
    try {
      phone = normalizePhone(parsed.data.phone);
    } catch (error) {
      return sendError(reply, 400, "VALIDATION", messageOf(error, "Invalid phone number."));
    }
    const dev = readDevOtp();
    if (!dev.enabled) {
      return sendError(reply, 503, "UNAVAILABLE", "OTP sending is not configured.");
    }
    void phone;
    // Development flow: the code is returned so the mobile client can proceed
    // without production SMS. Never enable this outside development.
    return { sent: true, devCode: dev.code };
  });

  app.post("/v1/auth/otp/verify", async (request, reply) => {
    const parsed = verifyBody.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, 400, "VALIDATION", "Phone, code, and profile details are invalid.");
    }
    let phone: string;
    try {
      phone = normalizePhone(parsed.data.phone);
    } catch (error) {
      return sendError(reply, 400, "VALIDATION", messageOf(error, "Invalid phone number."));
    }
    const dev = readDevOtp();
    if (!dev.enabled || parsed.data.code !== dev.code) {
      return sendError(reply, 401, "UNAUTHORIZED", "That code is not correct. Try again.");
    }
    const db = getDatabase();
    const existing = await db.select().from(users).where(eq(users.phoneE164, phone)).limit(1);
    const found = existing[0];
    let user = found;
    if (!user) {
      if (!parsed.data.firstName) {
        return sendError(reply, 400, "VALIDATION", "First name is required for a new account.");
      }
      const inserted = await db
        .insert(users)
        .values({
          phoneE164: phone,
          firstName: parsed.data.firstName,
          lastName: parsed.data.lastName ?? null,
        })
        .returning();
      user = inserted[0];
      if (!user) {
        return sendError(reply, 503, "UNAVAILABLE", "Could not create the account. Try again.");
      }
    }
    const token = createSession(user.id);
    try {
      await provisionTestnetWallet(user.id);
    } catch (error) {
      return sendError(
        reply,
        503,
        "UNAVAILABLE",
        `Signed in, but the demo Stellar wallet could not be set up (${messageOf(error, "network error")}). Try signing in again.`,
      );
    }
    return {
      token,
      user: { id: user.id, phone: user.phoneE164, firstName: user.firstName, lastName: user.lastName },
    };
  });

  app.get("/v1/me", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    const db = getDatabase();
    const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    const user = rows[0];
    if (!user) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    return { id: user.id, phone: user.phoneE164, firstName: user.firstName, lastName: user.lastName };
  });

  app.get("/v1/pots", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    const db = getDatabase();
    const rows = await db.select().from(pots).where(eq(pots.userId, userId)).orderBy(desc(pots.createdAt));
    const now = new Date();
    const total = rows.reduce((sum, row) => sum + BigInt(row.cachedBalanceMinor), 0n);
    return { pots: rows.map((row) => serializePot(row, now)), totalBalanceMinor: total.toString() };
  });

  app.post("/v1/pots", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    const parsed = createPotBody.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, 400, "VALIDATION", "Pot details are invalid. Check the name and type.");
    }
    const headerKey = request.headers["x-idempotency-key"];
    const idempotencyKey = Array.isArray(headerKey) ? headerKey[0] : headerKey;
    if (idempotencyKey) {
      const hit = idempotencyHit(userId, idempotencyKey);
      if (hit) {
        return reply.status(hit.status).send(hit.body);
      }
    }
    const { name, type } = parsed.data;
    let targetAmountMinor: bigint | null = null;
    let unlockAt: Date | null = null;
    try {
      if (type === "TARGET") {
        if (!parsed.data.targetAmount) {
          return sendError(reply, 400, "VALIDATION", "A target pot needs a goal amount.");
        }
        targetAmountMinor = parseKesToMinorUnits(parsed.data.targetAmount);
        if (parsed.data.unlockDate) {
          return sendError(reply, 400, "VALIDATION", "A target pot does not use an unlock date.");
        }
      } else if (type === "LOCKED") {
        if (!parsed.data.unlockDate) {
          return sendError(reply, 400, "VALIDATION", "A locked pot needs an unlock date in the future.");
        }
        unlockAt = nairobiDateToUtc(parsed.data.unlockDate);
        assertFutureUnlockDate(unlockAt);
        if (parsed.data.targetAmount) {
          targetAmountMinor = parseKesToMinorUnits(parsed.data.targetAmount);
        }
      } else if (parsed.data.targetAmount || parsed.data.unlockDate) {
        return sendError(reply, 400, "VALIDATION", "A flexible pot only needs a name.");
      }
    } catch (error) {
      return sendError(reply, 400, "VALIDATION", messageOf(error, "Pot details are invalid."));
    }

    const db = getDatabase();
    const id = randomUUID();
    const chainKey = createHash("sha256").update(id).digest();
    const inserted = await db
      .insert(pots)
      .values({
        id,
        chainKey,
        userId,
        name,
        type,
        targetAmountMinor,
        targetDate: parsed.data.targetDate ?? null,
        unlockAt,
        cachedBalanceMinor: 0n,
        status: "ACTIVE",
      })
      .returning();
    const potRow = inserted[0];
    if (!potRow) {
      return sendError(reply, 503, "UNAVAILABLE", "Could not create the pot. Try again.");
    }

    let ownerKey: string;
    try {
      ownerKey = (await loadUserKeypair(userId)).publicKey();
    } catch (error) {
      await db.delete(pots).where(eq(pots.id, id));
      return sendError(reply, 503, "UNAVAILABLE", messageOf(error, "Demo wallet is not ready."));
    }

    const op = await createOperation(db, {
      userId,
      potId: id,
      method: "create_pot",
      payload: { kind: "create_pot" },
    });
    const outcome = await submitChainCall(userId, op.operationId, {
      method: "create_pot",
      owner: ownerKey,
      potId: Buffer.from(chainKey),
      kind: type,
      targetAmountMinor,
      unlockAtSeconds: unlockAt ? Math.floor(unlockAt.getTime() / 1000) : null,
    });

    if (outcome.outcome === "SUCCESS") {
      await markSubmitted(db, op.id, outcome.hash);
      await db.transaction(async (tx) => {
        const inner = tx as unknown as Db;
        await projectConfirmedOperation(inner, { ...op, status: "SUBMITTED", transactionHash: outcome.hash });
        await markSuccess(inner, op.id, outcome.ledger);
      });
      const body = {
        pot: serializePot({ ...potRow, updatedAt: new Date() }, new Date()),
        transactionHash: outcome.hash,
      };
      if (idempotencyKey) {
        idempotencySave(userId, idempotencyKey, 201, body);
      }
      return reply.status(201).send(body);
    }
    if (outcome.outcome === "UNKNOWN") {
      await markSubmitted(db, op.id, outcome.hash);
      await markUnknown(db, op.id);
      const body = {
        processing: true,
        potId: id,
        message: "Still processing — your pot will appear with its activity shortly.",
      };
      return processingReply(reply, body.message);
    }
    await markFailed(db, op.id, outcome.errorCode);
    await db.delete(pots).where(eq(pots.id, id));
    const mapped = outcomeToHttp(outcome);
    if (mapped) {
      return sendError(reply, mapped.code === "LOCKED" ? 423 : 400, mapped.code, mapped.message);
    }
    return sendError(reply, 503, "UNAVAILABLE", `Could not create the pot on-chain (${outcome.errorCode}). No money moved.`);
  });

  app.get("/v1/pots/:id", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    const { id } = request.params as { id: string };
    const db = getDatabase();
    const rows = await db
      .select()
      .from(pots)
      .where(and(eq(pots.id, id), eq(pots.userId, userId)))
      .limit(1);
    const pot = rows[0];
    if (!pot) {
      return sendError(reply, 404, "NOT_FOUND", "That pot was not found.");
    }
    const names = await potNameMap(db, userId);
    const recent = await db
      .select()
      .from(activities)
      .where(and(eq(activities.userId, userId), eq(activities.potId, id)))
      .orderBy(desc(activities.occurredAt))
      .limit(10);
    const hashes = await successHashesFor(
      db,
      recent.map((row) => row.blockchainTransactionId),
    );
    return {
      pot: serializePot(pot, new Date()),
      recentActivity: recent.map((row) => serializeActivity(row, names, hashes)),
    };
  });

  app.get("/v1/wallet", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    let address: string;
    try {
      address = (await loadUserKeypair(userId)).publicKey();
    } catch (error) {
      return sendError(reply, 503, "UNAVAILABLE", messageOf(error, "Demo wallet is not ready."));
    }
    try {
      const balanceMinor = await readSacBalanceMinor(address);
      return { balanceMinor: balanceMinor.toString(), address };
    } catch (error) {
      return sendError(reply, 503, "UNAVAILABLE", messageOf(error, "Could not read the demo balance."));
    }
  });

  /** Demo cash-in: the distributor funds the user's wallet (stands in for M-Pesa). */
  app.post("/v1/wallet/topup", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    const parsed = moneyBody.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, 400, "VALIDATION", "Enter a valid amount greater than zero.");
    }
    let amountMinor: bigint;
    try {
      amountMinor = parseKesToMinorUnits(parsed.data.amount);
    } catch (error) {
      return sendError(reply, 400, "VALIDATION", messageOf(error, "Invalid amount."));
    }
    let address: string;
    try {
      address = (await loadUserKeypair(userId)).publicKey();
    } catch (error) {
      return sendError(reply, 503, "UNAVAILABLE", messageOf(error, "Demo wallet is not ready."));
    }
    const db = getDatabase();
    let payment: { hash: string; ledger: number | null };
    try {
      payment = await sendKesdPayment({
        signer: readFunderKeypair(),
        destination: address,
        amountMinor,
      });
    } catch (error) {
      return sendError(reply, 503, "UNAVAILABLE", messageOf(error, "Top-up failed. No money moved."));
    }
    const { activityRow } = await recordClassicPayment(db, {
      userId,
      method: "topup",
      activityType: "TOP_UP",
      amountMinor,
      hash: payment.hash,
      ledger: payment.ledger,
    });
    const balanceMinor = await readSacBalanceMinor(address);
    return {
      balanceMinor: balanceMinor.toString(),
      transactionHash: payment.hash,
      activity: {
        ...serializeActivity(activityRow, new Map()),
        transactionHash: payment.hash,
      },
    };
  });

  /** Demo cash-out: send liquid KESD back to the distributor (stands in for M-Pesa). */
  app.post("/v1/wallet/cashout", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    const parsed = moneyBody.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, 400, "VALIDATION", "Enter a valid amount greater than zero.");
    }
    let amountMinor: bigint;
    try {
      amountMinor = parseKesToMinorUnits(parsed.data.amount);
    } catch (error) {
      return sendError(reply, 400, "VALIDATION", messageOf(error, "Invalid amount."));
    }
    let address: string;
    let keypair: Awaited<ReturnType<typeof loadUserKeypair>>;
    try {
      keypair = await loadUserKeypair(userId);
      address = keypair.publicKey();
    } catch (error) {
      return sendError(reply, 503, "UNAVAILABLE", messageOf(error, "Demo wallet is not ready."));
    }
    const db = getDatabase();
    try {
      const balanceMinor = await readSacBalanceMinor(address);
      if (balanceMinor < amountMinor) {
        return sendError(reply, 400, "INSUFFICIENT", "That amount is more than the available demo balance.");
      }
    } catch (error) {
      return sendError(reply, 503, "UNAVAILABLE", messageOf(error, "Could not read the demo balance."));
    }
    let payment: { hash: string; ledger: number | null };
    try {
      payment = await sendKesdPayment({
        signer: keypair,
        destination: readFunderKeypair().publicKey(),
        amountMinor,
      });
    } catch (error) {
      return sendError(reply, 503, "UNAVAILABLE", messageOf(error, "Cash-out failed. No money moved."));
    }
    const { activityRow } = await recordClassicPayment(db, {
      userId,
      method: "cashout",
      activityType: "CASH_OUT",
      amountMinor,
      hash: payment.hash,
      ledger: payment.ledger,
    });
    const balanceMinor = await readSacBalanceMinor(address);
    return {
      balanceMinor: balanceMinor.toString(),
      transactionHash: payment.hash,
      activity: {
        ...serializeActivity(activityRow, new Map()),
        transactionHash: payment.hash,
      },
    };
  });

  app.post("/v1/pots/:id/deposits", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    const parsed = moneyBody.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, 400, "VALIDATION", "Enter a valid amount greater than zero.");
    }
    const headerKey = request.headers["x-idempotency-key"];
    const idempotencyKey = Array.isArray(headerKey) ? headerKey[0] : headerKey;
    if (idempotencyKey) {
      const hit = idempotencyHit(userId, idempotencyKey);
      if (hit) {
        return reply.status(hit.status).send(hit.body);
      }
    }
    let amountMinor: bigint;
    try {
      amountMinor = parseKesToMinorUnits(parsed.data.amount);
    } catch (error) {
      return sendError(reply, 400, "VALIDATION", messageOf(error, "Invalid amount."));
    }
    const { id } = request.params as { id: string };
    const result = await depositToPot(getDatabase(), userId, id, amountMinor);
    if (idempotencyKey && (result.status === 200 || result.status === 202)) {
      idempotencySave(userId, idempotencyKey, result.status, result.body);
    }
    return reply.status(result.status).send(result.body);
  });

  app.post("/v1/pots/:id/withdrawals", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    const parsed = moneyBody.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, 400, "VALIDATION", "Enter a valid amount greater than zero.");
    }
    const headerKey = request.headers["x-idempotency-key"];
    const idempotencyKey = Array.isArray(headerKey) ? headerKey[0] : headerKey;
    if (idempotencyKey) {
      const hit = idempotencyHit(userId, idempotencyKey);
      if (hit) {
        return reply.status(hit.status).send(hit.body);
      }
    }
    let amountMinor: bigint;
    try {
      amountMinor = parseKesToMinorUnits(parsed.data.amount);
    } catch (error) {
      return sendError(reply, 400, "VALIDATION", messageOf(error, "Invalid amount."));
    }
    const { id } = request.params as { id: string };
    const db = getDatabase();
    const potRows = await db
      .select()
      .from(pots)
      .where(and(eq(pots.id, id), eq(pots.userId, userId)))
      .limit(1);
    const pot = potRows[0];
    if (!pot || pot.status !== "ACTIVE") {
      return sendError(reply, 404, "NOT_FOUND", "That pot was not found.");
    }
    const now = new Date();
    const unlockAt = pot.unlockAt ? new Date(pot.unlockAt) : null;
    if (isPotLocked(pot.type as PotType, unlockAt, now) && unlockAt) {
      await db.insert(activities).values({
        userId,
        potId: pot.id,
        type: "WITHDRAWAL_BLOCKED",
        amountMinor,
        status: "COMPLETED",
        occurredAt: now,
      });
      const body = {
        error: {
          code: "LOCKED",
          message: `Your ${pot.name} Pot is locked until ${unlockAt.toISOString()}.`,
          unlockAt: unlockAt.toISOString(),
        },
      };
      return reply.status(423).send(body);
    }
    if (amountMinor > BigInt(pot.cachedBalanceMinor)) {
      return sendError(reply, 400, "INSUFFICIENT", "That amount is more than the available balance.");
    }

    let ownerKey: string;
    try {
      ownerKey = (await loadUserKeypair(userId)).publicKey();
    } catch (error) {
      return sendError(reply, 503, "UNAVAILABLE", messageOf(error, "Demo wallet is not ready."));
    }
    const op = await createOperation(db, {
      userId,
      potId: pot.id,
      method: "withdraw",
      payload: { kind: "withdraw", amountMinor: amountMinor.toString() },
    });
    const outcome = await submitChainCall(userId, op.operationId, {
      method: "withdraw",
      owner: ownerKey,
      potId: Buffer.from(pot.chainKey),
      amountMinor,
    });

    if (outcome.outcome === "SUCCESS") {
      await markSubmitted(db, op.id, outcome.hash);
      await db.transaction(async (tx) => {
        const inner = tx as unknown as Db;
        await projectConfirmedOperation(inner, { ...op, status: "SUBMITTED", transactionHash: outcome.hash });
        await markSuccess(inner, op.id, outcome.ledger);
      });
      const refreshed = await db.select().from(pots).where(eq(pots.id, pot.id)).limit(1);
      const updated = refreshed[0];
      const body = {
        pot: updated ? serializePot(updated, new Date()) : null,
        withdrawnMinor: amountMinor.toString(),
        transactionHash: outcome.hash,
      };
      if (idempotencyKey) {
        idempotencySave(userId, idempotencyKey, 200, body);
      }
      return body;
    }
    if (outcome.outcome === "UNKNOWN") {
      await markSubmitted(db, op.id, outcome.hash);
      await markUnknown(db, op.id);
      const message = "Still processing — your balance will update once confirmed. Check Activity shortly.";
      const body = { processing: true, message };
      if (idempotencyKey) {
        idempotencySave(userId, idempotencyKey, 202, body);
      }
      return processingReply(reply, message);
    }
    await markFailed(db, op.id, outcome.errorCode);
    // The contract's own lock check refused (ContractError::PotLocked = 13),
    // e.g. the ledger clock is behind the server's. Audit it like the pre-check.
    if (pot.type === "LOCKED" && outcome.errorCode === "contract error 13") {
      await db.insert(activities).values({
        userId,
        potId: pot.id,
        type: "WITHDRAWAL_BLOCKED",
        amountMinor,
        status: "COMPLETED",
        occurredAt: now,
      });
      return sendError(reply, 423, "LOCKED", `Your ${pot.name} Pot is still locked.`);
    }
    const mapped = outcomeToHttp(outcome);
    if (mapped) {
      const status = mapped.code === "INSUFFICIENT" ? 400 : mapped.code === "LOCKED" ? 423 : 503;
      return sendError(reply, status, mapped.code, mapped.message);
    }
    return sendError(reply, 503, "UNAVAILABLE", `Withdrawal failed (${outcome.errorCode}). No money moved. Try again.`);
  });

  app.get("/v1/rules", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    const db = getDatabase();
    const rows = await db
      .select()
      .from(savingsRules)
      .where(eq(savingsRules.userId, userId))
      .orderBy(desc(savingsRules.createdAt));
    const names = await potNameMap(db, userId);
    return {
      rules: rows.map((row) =>
        serializeRule(row, names.get(row.destinationPotId) ?? "Unknown pot"),
      ),
    };
  });

  app.post("/v1/rules", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    if ((request.body as { kind?: unknown } | null)?.kind === "PAYDAY") {
      // Payday rules are an off-chain schedule (the contract only knows the
      // percentage rule), so nothing is submitted to Stellar here.
      const payday = createPaydayRuleBody.safeParse(request.body);
      if (!payday.success) {
        return sendError(reply, 400, "VALIDATION", "Choose an amount, a day from 1 to 28 and a pot.");
      }
      let amountMinor: bigint;
      try {
        amountMinor = parseKesToMinorUnits(payday.data.amount);
      } catch (error) {
        return sendError(reply, 400, "VALIDATION", messageOf(error, "Invalid amount."));
      }
      const db = getDatabase();
      const destRows = await db
        .select()
        .from(pots)
        .where(and(eq(pots.id, payday.data.destinationPotId), eq(pots.userId, userId)))
        .limit(1);
      const dest = destRows[0];
      if (!dest || dest.status !== "ACTIVE") {
        return sendError(reply, 400, "VALIDATION", "Choose one of your active pots as the destination.");
      }
      const now = new Date();
      const rule = await db.transaction(async (tx) => {
        const inserted = await tx
          .insert(savingsRules)
          .values({
            userId,
            type: "FIXED",
            destinationPotId: dest.id,
            fixedAmountMinor: amountMinor,
            dayOfMonth: payday.data.dayOfMonth,
            lastRunMonth: paydayStartMarker(payday.data.dayOfMonth, null, now),
          })
          .returning();
        await tx.insert(activities).values({
          userId,
          potId: dest.id,
          type: "RULE_CREATED",
          amountMinor: null,
          status: "COMPLETED",
          occurredAt: now,
        });
        return inserted[0];
      });
      if (!rule) {
        return sendError(reply, 503, "UNAVAILABLE", "Could not create the rule. Try again.");
      }
      return reply.status(201).send({ rule: serializeRule(rule, dest.name) });
    }
    const parsed = createRuleBody.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, 400, "VALIDATION", "Rule details are invalid.");
    }
    let bps: number;
    try {
      bps = assertValidPercentageBps(parsed.data.percentageBps);
    } catch (error) {
      return sendError(reply, 400, "VALIDATION", messageOf(error, "Invalid percentage."));
    }
    const db = getDatabase();
    const destRows = await db
      .select()
      .from(pots)
      .where(and(eq(pots.id, parsed.data.destinationPotId), eq(pots.userId, userId)))
      .limit(1);
    const dest = destRows[0];
    if (!dest || dest.status !== "ACTIVE") {
      return sendError(reply, 400, "VALIDATION", "Choose one of your active pots as the destination.");
    }
    const existing = await db
      .select()
      .from(savingsRules)
      .where(and(eq(savingsRules.userId, userId), eq(savingsRules.active, true), eq(savingsRules.type, "PERCENTAGE")))
      .limit(1);
    if (existing[0]) {
      return sendError(reply, 409, "CONFLICT", "You already have an active rule. Turn it off before creating a new one.");
    }
    let ownerKey: string;
    try {
      ownerKey = (await loadUserKeypair(userId)).publicKey();
    } catch (error) {
      return sendError(reply, 503, "UNAVAILABLE", messageOf(error, "Demo wallet is not ready."));
    }
    const op = await createOperation(db, {
      userId,
      potId: dest.id,
      method: "set_percentage_rule",
      payload: { kind: "set_rule", percentageBps: bps, active: true, destinationPotId: dest.id },
    });
    const outcome = await submitChainCall(userId, op.operationId, {
      method: "set_percentage_rule",
      owner: ownerKey,
      destinationPotId: Buffer.from(dest.chainKey),
      percentageBps: bps,
      active: true,
    });

    if (outcome.outcome === "SUCCESS") {
      await markSubmitted(db, op.id, outcome.hash);
      let ruleId = "";
      await db.transaction(async (tx) => {
        const inner = tx as unknown as Db;
        await projectConfirmedOperation(inner, { ...op, status: "SUBMITTED", transactionHash: outcome.hash });
        await markSuccess(inner, op.id, outcome.ledger);
        const created = await inner
          .select({ id: savingsRules.id })
          .from(savingsRules)
          .where(
            and(
              eq(savingsRules.userId, userId),
              eq(savingsRules.destinationPotId, dest.id),
              eq(savingsRules.type, "PERCENTAGE"),
            ),
          )
          .orderBy(desc(savingsRules.createdAt))
          .limit(1);
        ruleId = created[0]?.id ?? "";
      });
      return reply.status(201).send({
        rule: {
          id: ruleId,
          type: "PERCENTAGE",
          kind: "PERCENTAGE",
          percentageBps: bps,
          amountMinor: null,
          dayOfMonth: null,
          destinationPotId: dest.id,
          destinationName: dest.name,
          active: true,
          description: describePercentageRule(bps, dest.name),
        },
        transactionHash: outcome.hash,
      });
    }
    if (outcome.outcome === "UNKNOWN") {
      await markSubmitted(db, op.id, outcome.hash);
      await markUnknown(db, op.id);
      return processingReply(reply, "Still processing — your rule will activate once confirmed. Check Activity shortly.");
    }
    await markFailed(db, op.id, outcome.errorCode);
    return sendError(reply, 503, "UNAVAILABLE", `Could not create the rule on-chain (${outcome.errorCode}). Try again.`);
  });

  app.patch("/v1/rules/:id", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    const parsed = toggleRuleBody.safeParse(request.body);
    if (!parsed.success) {
      return sendError(reply, 400, "VALIDATION", "Rule update is invalid.");
    }
    const { id } = request.params as { id: string };
    const db = getDatabase();
    const rows = await db
      .select()
      .from(savingsRules)
      .where(and(eq(savingsRules.id, id), eq(savingsRules.userId, userId)))
      .limit(1);
    const rule = rows[0];
    if (!rule) {
      return sendError(reply, 404, "NOT_FOUND", "That rule was not found.");
    }
    if (rule.type === "FIXED" && rule.dayOfMonth !== null) {
      // Payday rules live off-chain: toggle in the database only.
      const now = new Date();
      const { active } = parsed.data;
      const dayOfMonth = rule.dayOfMonth;
      if (active !== rule.active) {
        await db.transaction(async (tx) => {
          await tx
            .update(savingsRules)
            .set({
              active,
              lastRunMonth: active
                ? paydayStartMarker(dayOfMonth, rule.lastRunMonth, now)
                : rule.lastRunMonth,
              updatedAt: now,
            })
            .where(eq(savingsRules.id, rule.id));
          await tx.insert(activities).values({
            userId,
            potId: rule.destinationPotId,
            type: active ? "RULE_CREATED" : "RULE_DISABLED",
            amountMinor: null,
            status: "COMPLETED",
            occurredAt: now,
          });
        });
      }
      return { rule: { id: rule.id, active } };
    }
    if (parsed.data.active) {
      const other = await db
        .select()
        .from(savingsRules)
        .where(and(eq(savingsRules.userId, userId), eq(savingsRules.active, true), eq(savingsRules.type, "PERCENTAGE")))
        .limit(1);
      const active = other[0];
      if (active && active.id !== rule.id) {
        return sendError(reply, 409, "CONFLICT", "You already have an active rule. Turn it off first.");
      }
    }
    if (rule.percentageBps === null) {
      return sendError(reply, 400, "VALIDATION", "Only percentage rules can be toggled in the MVP.");
    }
    const destRows = await db
      .select()
      .from(pots)
      .where(and(eq(pots.id, rule.destinationPotId), eq(pots.userId, userId)))
      .limit(1);
    const dest = destRows[0];
    if (!dest) {
      return sendError(reply, 400, "VALIDATION", "The rule destination is no longer available.");
    }
    let ownerKey: string;
    try {
      ownerKey = (await loadUserKeypair(userId)).publicKey();
    } catch (error) {
      return sendError(reply, 503, "UNAVAILABLE", messageOf(error, "Demo wallet is not ready."));
    }
    const op = await createOperation(db, {
      userId,
      potId: dest.id,
      method: "set_percentage_rule",
      payload: {
        kind: "toggle_rule",
        ruleId: rule.id,
        percentageBps: rule.percentageBps,
        active: parsed.data.active,
        destinationPotId: dest.id,
      },
    });
    const outcome = await submitChainCall(userId, op.operationId, {
      method: "set_percentage_rule",
      owner: ownerKey,
      destinationPotId: Buffer.from(dest.chainKey),
      percentageBps: rule.percentageBps,
      active: parsed.data.active,
    });

    if (outcome.outcome === "SUCCESS") {
      await markSubmitted(db, op.id, outcome.hash);
      await db.transaction(async (tx) => {
        const inner = tx as unknown as Db;
        await projectConfirmedOperation(inner, { ...op, status: "SUBMITTED", transactionHash: outcome.hash });
        await markSuccess(inner, op.id, outcome.ledger);
      });
      return { rule: { id: rule.id, active: parsed.data.active }, transactionHash: outcome.hash };
    }
    if (outcome.outcome === "UNKNOWN") {
      await markSubmitted(db, op.id, outcome.hash);
      await markUnknown(db, op.id);
      return processingReply(reply, "Still processing — the rule update will apply once confirmed.");
    }
    await markFailed(db, op.id, outcome.errorCode);
    return sendError(reply, 503, "UNAVAILABLE", `Could not update the rule on-chain (${outcome.errorCode}). Try again.`);
  });

  app.get("/v1/activity", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    const query = request.query as { limit?: string };
    const limit = Math.min(Math.max(Number(query.limit ?? 50) || 50, 1), 100);
    const db = getDatabase();
    const names = await potNameMap(db, userId);
    const rows = await db
      .select()
      .from(activities)
      .where(eq(activities.userId, userId))
      .orderBy(desc(activities.occurredAt))
      .limit(limit);
    const hashes = await successHashesFor(
      db,
      rows.map((row) => row.blockchainTransactionId),
    );
    return { activities: rows.map((row) => serializeActivity(row, names, hashes)) };
  });

  app.get("/v1/activity/:id", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    const { id } = request.params as { id: string };
    const db = getDatabase();
    const rows = await db
      .select()
      .from(activities)
      .where(and(eq(activities.id, id), eq(activities.userId, userId)))
      .limit(1);
    const activity = rows[0];
    if (!activity) {
      return sendError(reply, 404, "NOT_FOUND", "That activity was not found.");
    }
    const names = await potNameMap(db, userId);
    const tx = await activityTransaction(db, activity.blockchainTransactionId);
    const hash = tx?.hash ?? null;
    const hashes = new Map<string, string>();
    if (activity.blockchainTransactionId && hash) {
      hashes.set(activity.blockchainTransactionId, hash);
    }
    return {
      activity: serializeActivity(activity, names, hashes),
      stellar: {
        network: "TESTNET",
        transactionHash: hash,
        contractId: tx?.contractId ?? null,
        verification: hash ? "confirmed" : "pending",
        note: hash
          ? "Confirmed on Stellar Testnet. Verify independently with the transaction hash."
          : "Testnet demo only. This activity has no on-chain transaction yet.",
      },
    };
  });

  app.get("/v1/insights", async (request, reply) => {
    const userId = userIdFrom(request);
    if (!userId) {
      return sendError(reply, 401, "UNAUTHORIZED", "Sign in to continue.");
    }
    const db = getDatabase();
    const now = new Date();
    const potRows = await db
      .select()
      .from(pots)
      .where(and(eq(pots.userId, userId), eq(pots.status, "ACTIVE")));
    const serialized = potRows.map((row) => serializePot(row, now));
    const total = serialized.reduce((sum, pot) => sum + BigInt(pot.balanceMinor), 0n);

    // "Saving" = completed money arriving in a pot: manual deposits, payday
    // deposits and Autopilot allocations. All three count towards the streak
    // and month-to-date; the last two are what Autopilot saved by itself.
    const savedRows = await db
      .select({
        type: activities.type,
        amountMinor: activities.amountMinor,
        occurredAt: activities.occurredAt,
      })
      .from(activities)
      .where(
        and(
          eq(activities.userId, userId),
          eq(activities.status, "COMPLETED"),
          inArray(activities.type, ["DEPOSIT", "PAYDAY_DEPOSIT", "AUTO_ALLOCATION"]),
        ),
      );
    const monthStart = nairobiMonthStart(now);
    let monthToDate = 0n;
    let autoSavedThisMonth = 0n;
    for (const row of savedRows) {
      if (row.amountMinor === null || new Date(row.occurredAt) < monthStart) {
        continue;
      }
      monthToDate += BigInt(row.amountMinor);
      if (row.type !== "DEPOSIT") {
        autoSavedThisMonth += BigInt(row.amountMinor);
      }
    }

    const targets = serialized.filter(
      (pot) => pot.type === "TARGET" && pot.targetAmountMinor !== null,
    );
    const goalsReached = targets.filter((pot) => pot.goalReached).length;
    const open = targets
      .filter((pot) => !pot.goalReached && pot.progress !== null)
      .sort((a, b) => (b.progress ?? 0) - (a.progress ?? 0));
    const closest = open[0];
    const ruleRows = await db
      .select({ id: savingsRules.id })
      .from(savingsRules)
      .where(and(eq(savingsRules.userId, userId), eq(savingsRules.active, true)));

    return {
      totalBalanceMinor: total.toString(),
      monthToDateMinor: monthToDate.toString(),
      autoSavedThisMonthMinor: autoSavedThisMonth.toString(),
      streakWeeks: streakWeeks(
        savedRows.map((row) => new Date(row.occurredAt)),
        now,
      ),
      activePots: serialized.length,
      goalsReached,
      activeRules: ruleRows.length,
      closestGoal: closest
        ? {
            potId: closest.id,
            name: closest.name,
            progress: closest.progress,
            remainingMinor: closest.remainingMinor,
            pacing: closest.pacing,
          }
        : null,
    };
  });

  return app;
}
