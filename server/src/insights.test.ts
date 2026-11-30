import { createHash, randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

import { getDatabase } from "../../src/server/db/client";
import { activities, pots, users } from "../../src/server/db/schema";
import { buildApp } from "./app";
import { clearSessionsForTests, createSession } from "./auth";

// Offline-safe (Postgres only, no Stellar): pacing serialization + insights.
const RUN_DB_TESTS = Boolean(process.env.DATABASE_URL);

const app = buildApp();

beforeAll(async () => {
  clearSessionsForTests();
  await app.ready();
});

describe.skipIf(!RUN_DB_TESTS)("pacing and insights", () => {
  it("reports weekly pace on dated target pots and monthly insights", async () => {
    const db = getDatabase();
    const insertedUser = await db
      .insert(users)
      .values({
        phoneE164: `+254798${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`,
        firstName: "Pace",
      })
      .returning();
    const maybeUser = insertedUser[0];
    if (!maybeUser) {
      throw new Error("user insert failed");
    }
    const user: typeof maybeUser = maybeUser;
    const token = createSession(user.id);
    const headers = { authorization: `Bearer ${token}` };

    const id = randomUUID();
    await db.insert(pots).values({
      id,
      chainKey: createHash("sha256").update(id).digest(),
      userId: user.id,
      name: "Laptop",
      type: "TARGET",
      targetAmountMinor: 15_000_000n,
      targetDate: "2027-03-15",
      cachedBalanceMinor: 4_750_000n,
      status: "ACTIVE",
    });
    await db.insert(activities).values({
      userId: user.id,
      potId: id,
      type: "DEPOSIT",
      amountMinor: 4_750_000n,
      status: "COMPLETED",
      occurredAt: new Date(),
    });

    const list = await app.inject({ method: "GET", url: "/v1/pots", headers });
    expect(list.statusCode).toBe(200);
    const laptop = (
      list.json() as {
        pots: { id: string; pacing: { weeklyMinor: string; weeksLeft: number } | null }[];
      }
    ).pots.find((pot) => pot.id === id);
    expect(laptop?.pacing).not.toBeNull();
    expect(BigInt(laptop?.pacing?.weeklyMinor ?? "0") > 0n).toBe(true);
    expect((laptop?.pacing?.weeksLeft ?? 0) > 0).toBe(true);

    const insights = await app.inject({ method: "GET", url: "/v1/insights", headers });
    expect(insights.statusCode).toBe(200);
    expect(insights.json()).toMatchObject({
      totalBalanceMinor: "4750000",
      monthToDateMinor: "4750000",
      activePots: 1,
      goalsReached: 0,
      activeRules: 0,
      closestGoal: { potId: id, name: "Laptop" },
    });

    await db.delete(users).where(eq(users.id, user.id));
  });

  it("reports the saving streak and what Autopilot saved this month", async () => {
    const db = getDatabase();
    const [user] = await db
      .insert(users)
      .values({
        phoneE164: `+254796${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`,
        firstName: "Streak",
      })
      .returning();
    if (!user) {
      throw new Error("user insert failed");
    }
    const headers = { authorization: `Bearer ${createSession(user.id)}` };
    const insights = async () =>
      (await app.inject({ method: "GET", url: "/v1/insights", headers })).json() as Record<string, unknown>;

    expect(await insights()).toMatchObject({ streakWeeks: 0, autoSavedThisMonthMinor: "0" });

    const now = Date.now();
    const day = 24 * 60 * 60 * 1_000;
    const row = (
      type: "DEPOSIT" | "PAYDAY_DEPOSIT" | "AUTO_ALLOCATION" | "WITHDRAWAL",
      amountMinor: bigint,
      daysAgo: number,
      status: "COMPLETED" | "FAILED" = "COMPLETED",
    ) => ({ userId: user.id, type, amountMinor, status, occurredAt: new Date(now - daysAgo * day) });
    await db.insert(activities).values([
      row("PAYDAY_DEPOSIT", 9_007_199_254_740_993n, 0), // beyond Number.MAX_SAFE_INTEGER
      row("AUTO_ALLOCATION", 200_000n, 0),
      row("DEPOSIT", 1_800_000n, 0), // manual: streak yes, Autopilot total no
      row("PAYDAY_DEPOSIT", 500_000n, 0, "FAILED"), // not completed: ignored
      row("WITHDRAWAL", 100_000n, 0), // not a deposit: ignored
      row("AUTO_ALLOCATION", 300_000n, 40), // an earlier month: ignored
      row("DEPOSIT", 100_000n, 7),
      row("AUTO_ALLOCATION", 100_000n, 14),
      // nothing 21 days ago: the streak stops at three weeks
      row("DEPOSIT", 100_000n, 28),
    ]);

    const result = await insights();
    expect(result.streakWeeks).toBe(3);
    // Rows from 7 and 14 days ago count only if they fall in this Nairobi month.
    const monthStart = new Date(new Date(now + 3 * 60 * 60 * 1_000).toISOString().slice(0, 7) + "-01T00:00:00+03:00");
    const expected =
      9_007_199_254_740_993n + 200_000n + (now - 14 * day >= monthStart.getTime() ? 100_000n : 0n);
    expect(result.autoSavedThisMonthMinor).toBe(expected.toString());

    await db.delete(users).where(eq(users.id, user.id));
  });
});
