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
});
