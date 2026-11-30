import { createHash, randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { nairobiMonthDay } from "../../src/domain/schedule";
import { getDatabase } from "../../src/server/db/client";
import { activities, blockchainTransactions, pots, savingsRules, users } from "../../src/server/db/schema";
import { buildApp } from "./app";
import { clearSessionsForTests, createSession } from "./auth";
import { runPaydayRules } from "./payday";

// Postgres only: the wallet read and the deposit are faked, so nothing here
// touches Stellar. The real payday deposit runs in app.test.ts, in the same
// file as the other live suites because they share the funder account.
const RUN_DB_TESTS = Boolean(process.env.DATABASE_URL);

const app = buildApp();
const createdUserIds: string[] = [];

beforeAll(async () => {
  clearSessionsForTests();
  await app.ready();
});

afterAll(async () => {
  // Leave no test payday rules behind for the real scheduler to pick up.
  for (const id of createdUserIds) {
    await getDatabase().delete(users).where(eq(users.id, id));
  }
});

function uniquePhone(): string {
  return `+254797${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`;
}

/** A user with one Flexible pot, inserted directly (no wallet, no Stellar). */
async function seedUser(potName = "Emergency Fund") {
  const db = getDatabase();
  const [user] = await db.insert(users).values({ phoneE164: uniquePhone(), firstName: "Payday" }).returning();
  if (!user) {
    throw new Error("user insert failed");
  }
  createdUserIds.push(user.id);
  const potId = randomUUID();
  await db.insert(pots).values({
    id: potId,
    chainKey: createHash("sha256").update(potId).digest(),
    userId: user.id,
    name: potName,
    type: "FLEXIBLE",
  });
  return { userId: user.id, potId, headers: { authorization: `Bearer ${createSession(user.id)}` } };
}

type RuleJson = {
  id: string;
  type: string;
  kind: string;
  percentageBps: number | null;
  amountMinor: string | null;
  dayOfMonth: number | null;
  destinationPotId: string;
  destinationName: string;
  active: boolean;
  description: string;
};

describe.skipIf(!RUN_DB_TESTS)("payday rule API", () => {
  it("validates the payday body server-side", async () => {
    const mine = await seedUser();
    const other = await seedUser();
    const post = (payload: Record<string, unknown>, headers: Record<string, string> = mine.headers) =>
      app.inject({ method: "POST", url: "/v1/rules", headers, payload });
    const valid = { kind: "PAYDAY", amount: "5000", dayOfMonth: 25, destinationPotId: mine.potId };

    expect((await post(valid, {})).statusCode).toBe(401);
    for (const dayOfMonth of [0, 29, 31, 1.5, "25", null]) {
      expect((await post({ ...valid, dayOfMonth })).statusCode, `day ${String(dayOfMonth)}`).toBe(400);
    }
    for (const amount of ["0", "-5", "abc", "10.999", "9999999999999", 5000, ""]) {
      expect((await post({ ...valid, amount })).statusCode, `amount ${String(amount)}`).toBe(400);
    }
    // Someone else's pot, an unknown pot and an archived pot are all refused.
    expect((await post({ ...valid, destinationPotId: other.potId })).statusCode).toBe(400);
    expect((await post({ ...valid, destinationPotId: randomUUID() })).statusCode).toBe(400);
    await getDatabase().update(pots).set({ status: "ARCHIVED" }).where(eq(pots.id, mine.potId));
    expect((await post(valid)).statusCode).toBe(400);

    const rules = await getDatabase().select().from(savingsRules).where(eq(savingsRules.userId, mine.userId));
    expect(rules).toHaveLength(0);
  });

  it("creates without a chain transaction, lists the full shape, and toggles", async () => {
    const db = getDatabase();
    const { userId, potId, headers } = await seedUser();
    // An active percentage rule must not block payday rules (or vice versa).
    await db.insert(savingsRules).values({ userId, type: "PERCENTAGE", destinationPotId: potId, percentageBps: 1_000 });

    const created = await app.inject({
      method: "POST",
      url: "/v1/rules",
      headers,
      payload: { kind: "PAYDAY", amount: "5,000.50", dayOfMonth: 28, destinationPotId: potId },
    });
    expect(created.statusCode).toBe(201);
    const body = created.json() as { rule: RuleJson; transactionHash?: string };
    expect(body.transactionHash).toBeUndefined();
    const expected = {
      id: body.rule.id,
      type: "FIXED",
      kind: "PAYDAY",
      percentageBps: null,
      amountMinor: "500050",
      dayOfMonth: 28,
      destinationPotId: potId,
      destinationName: "Emergency Fund",
      active: true,
      description: "Save KES 5,000.50 on day 28 of every month → Emergency Fund",
    };
    expect(body.rule).toEqual(expected);

    const listed = await app.inject({ method: "GET", url: "/v1/rules", headers });
    const rules = (listed.json() as { rules: RuleJson[] }).rules;
    expect(rules).toHaveLength(2);
    expect(rules.find((rule) => rule.kind === "PAYDAY")).toEqual(expected);
    expect(rules.find((rule) => rule.kind === "PERCENTAGE")).toEqual({
      id: expect.any(String),
      type: "PERCENTAGE",
      kind: "PERCENTAGE",
      percentageBps: 1_000,
      amountMinor: null,
      dayOfMonth: null,
      destinationPotId: potId,
      destinationName: "Emergency Fund",
      active: true,
      description: "Save 10% of deposits → Emergency Fund",
    });

    const toggle = (active: boolean) =>
      app.inject({ method: "PATCH", url: `/v1/rules/${body.rule.id}`, headers, payload: { active } });
    const off = await toggle(false);
    expect(off.statusCode).toBe(200);
    expect(off.json()).toEqual({ rule: { id: body.rule.id, active: false } });
    const afterOff = await app.inject({ method: "GET", url: "/v1/rules", headers });
    expect((afterOff.json() as { rules: RuleJson[] }).rules.find((rule) => rule.kind === "PAYDAY")?.active).toBe(false);
    // Back on while the percentage rule is still active: no "one active rule" conflict.
    expect((await toggle(true)).statusCode).toBe(200);

    // Another user cannot toggle it.
    const stranger = await seedUser();
    const foreign = await app.inject({
      method: "PATCH",
      url: `/v1/rules/${body.rule.id}`,
      headers: stranger.headers,
      payload: { active: false },
    });
    expect(foreign.statusCode).toBe(404);

    // Off-chain: no Stellar operation was created; the activity feed has the audit trail.
    const chain = await db.select().from(blockchainTransactions).where(eq(blockchainTransactions.userId, userId));
    expect(chain).toHaveLength(0);
    const feed = await db.select().from(activities).where(eq(activities.userId, userId));
    expect(feed.map((row) => row.type).sort()).toEqual(["RULE_CREATED", "RULE_CREATED", "RULE_DISABLED"]);
  });

  it("starts a rule created after its day from next month", async () => {
    const { userId, potId, headers } = await seedUser();
    const today = nairobiMonthDay(new Date());
    const created = await app.inject({
      method: "POST",
      url: "/v1/rules",
      headers,
      payload: { kind: "PAYDAY", amount: "100", dayOfMonth: 1, destinationPotId: potId },
    });
    expect(created.statusCode).toBe(201);
    const [row] = await getDatabase().select().from(savingsRules).where(eq(savingsRules.userId, userId));
    expect(row?.lastRunMonth ?? null).toBe(today.day > 1 ? today.month : null);
  });
});

describe.skipIf(!RUN_DB_TESTS)("payday scheduler (database only, fake wallet and deposit)", () => {
  // Nairobi wall-clock instants in a month no real rule has run in.
  const eat = (value: string) => new Date(`${value}+03:00`);

  async function seedRule(dayOfMonth: number, values: Partial<typeof savingsRules.$inferInsert> = {}) {
    const seeded = await seedUser();
    const [rule] = await getDatabase()
      .insert(savingsRules)
      .values({
        userId: seeded.userId,
        type: "FIXED",
        destinationPotId: seeded.potId,
        fixedAmountMinor: 250_000n,
        dayOfMonth,
        ...values,
      })
      .returning();
    if (!rule) {
      throw new Error("rule insert failed");
    }
    return { ...seeded, ruleId: rule.id };
  }

  /** Fakes that only ever act for the given users; every other rule in the
   * database looks unfunded, so the pass leaves it completely untouched. */
  function fakes(balances: Record<string, bigint>, status: number | Error = 200) {
    const deposits: { userId: string; potId: string; amountMinor: bigint; activityType?: string }[] = [];
    const deps: NonNullable<Parameters<typeof runPaydayRules>[1]> = {
      balanceOf: async (userId) => balances[userId] ?? 0n,
      deposit: async (_db, userId, potId, amountMinor, activityType) => {
        deposits.push({ userId, potId, amountMinor, activityType });
        if (status instanceof Error) {
          throw status;
        }
        return { status, body: {} };
      },
    };
    return { deps, deposits };
  }

  const marker = async (ruleId: string) =>
    (await getDatabase().select().from(savingsRules).where(eq(savingsRules.id, ruleId)))[0]?.lastRunMonth ?? null;

  it("waits for the day, deposits once, and never twice in a month", async () => {
    const rule = await seedRule(10);
    const { deps, deposits } = fakes({ [rule.userId]: 250_000n });

    await runPaydayRules(eat("2031-03-09T23:59:59"), deps);
    expect(deposits).toHaveLength(0);

    await runPaydayRules(eat("2031-03-10T00:00:00"), deps);
    expect(deposits).toEqual([
      { userId: rule.userId, potId: rule.potId, amountMinor: 250_000n, activityType: "PAYDAY_DEPOSIT" },
    ]);
    expect(await marker(rule.ruleId)).toBe("2031-03");

    // Later passes in the same month (same process or after a restart: the
    // claim lives in the database) must not deposit again.
    await runPaydayRules(eat("2031-03-10T01:00:00"), deps);
    await runPaydayRules(eat("2031-03-31T23:00:00"), fakes({ [rule.userId]: 250_000n }).deps);
    expect(deposits).toHaveLength(1);

    // Next month, before the day: nothing. On the day: one more.
    await runPaydayRules(eat("2031-04-09T12:00:00"), deps);
    expect(deposits).toHaveLength(1);
    await runPaydayRules(eat("2031-04-10T12:00:00"), deps);
    expect(deposits).toHaveLength(2);
  });

  it("skips an underfunded wallet without claiming, then runs once funded", async () => {
    const rule = await seedRule(10);
    const poor = fakes({ [rule.userId]: 249_999n });
    const summary = await runPaydayRules(eat("2031-03-10T08:00:00"), poor.deps);
    expect(poor.deposits).toHaveLength(0);
    expect(summary.skipped).toBeGreaterThanOrEqual(1);
    expect(await marker(rule.ruleId)).toBeNull();
    const feed = await getDatabase().select().from(activities).where(eq(activities.userId, rule.userId));
    expect(feed).toHaveLength(0);

    const funded = fakes({ [rule.userId]: 250_000n });
    await runPaydayRules(eat("2031-03-12T08:00:00"), funded.deps);
    expect(funded.deposits).toHaveLength(1);
  });

  it("keeps the claim when the outcome is uncertain (202, 5xx, crash)", async () => {
    for (const status of [202, 503, new Error("connection lost")]) {
      const rule = await seedRule(10);
      const { deps, deposits } = fakes({ [rule.userId]: 250_000n }, status);
      await runPaydayRules(eat("2031-03-10T08:00:00"), deps);
      await runPaydayRules(eat("2031-03-10T09:00:00"), deps);
      expect(deposits, String(status)).toHaveLength(1);
      expect(await marker(rule.ruleId)).toBe("2031-03");
    }
  });

  it("releases the claim when the deposit was refused before submission (4xx)", async () => {
    const rule = await seedRule(10, { lastRunMonth: "2031-02" });
    const { deps, deposits } = fakes({ [rule.userId]: 250_000n }, 404);
    await runPaydayRules(eat("2031-03-10T08:00:00"), deps);
    expect(await marker(rule.ruleId)).toBe("2031-02");
    await runPaydayRules(eat("2031-03-10T09:00:00"), deps);
    expect(deposits).toHaveLength(2);
  });

  it("ignores inactive rules and keeps going when one rule throws", async () => {
    const broken = await seedRule(10);
    const healthy = await seedRule(10);
    const inactive = await seedRule(10, { active: false });
    const deposited: string[] = [];
    const summary = await runPaydayRules(eat("2031-03-15T08:00:00"), {
      balanceOf: async (userId) => {
        if (userId === broken.userId) {
          throw new Error("wallet unreadable");
        }
        return userId === healthy.userId || userId === inactive.userId ? 250_000n : 0n;
      },
      deposit: async (_db, userId) => {
        deposited.push(userId);
        return { status: 200, body: {} };
      },
    });
    expect(deposited).toEqual([healthy.userId]);
    expect(summary.failed).toBeGreaterThanOrEqual(1);
    expect(await marker(broken.ruleId)).toBeNull();
    expect(await marker(inactive.ruleId)).toBeNull();
  });
});
