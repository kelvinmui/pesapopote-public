import { createHash, randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { getDatabase } from "../db/client";
import { activities, pots, users } from "../db/schema";
import {
  createOperation,
  markSuccess,
  projectConfirmedOperation,
} from "./transactions";

// Offline-safe: exercises op records + idempotent projection replay against
// Postgres without touching Stellar.
const RUN_DB_TESTS = Boolean(process.env.DATABASE_URL);

describe.skipIf(!RUN_DB_TESTS)("operation projection", () => {
  it("replays a confirmed split deposit exactly once", async () => {
    const db = getDatabase();
    const insertedUser = await db
      .insert(users)
      .values({ phoneE164: `+254799${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`, firstName: "Replay" })
      .returning();
    const maybeUser = insertedUser[0];
    if (!maybeUser) {
      throw new Error("user insert failed");
    }
    const user: typeof maybeUser = maybeUser;

    async function makePot(name: string) {
      const id = randomUUID();
      const rows = await db
        .insert(pots)
        .values({
          id,
          chainKey: createHash("sha256").update(id).digest(),
          userId: user.id,
          name,
          type: "FLEXIBLE",
          cachedBalanceMinor: 0n,
          status: "ACTIVE",
        })
        .returning();
      const pot = rows[0];
      if (!pot) {
        throw new Error("pot insert failed");
      }
      return pot;
    }

    const source = await makePot("Source");
    const dest = await makePot("Dest");

    const op = await createOperation(db, {
      userId: user.id,
      potId: source.id,
      method: "deposit",
      payload: {
        kind: "deposit",
        amountMinor: "2000000",
        creditSourceMinor: "1800000",
        allocationMinor: "200000",
        destinationPotId: dest.id,
      },
    });

    await db.transaction(async (tx) => {
      const inner = tx as unknown as Parameters<typeof projectConfirmedOperation>[0];
      await projectConfirmedOperation(inner, op);
      await markSuccess(inner, op.id, 12345);
    });
    // Replay must be a no-op.
    await db.transaction(async (tx) => {
      const inner = tx as unknown as Parameters<typeof projectConfirmedOperation>[0];
      await projectConfirmedOperation(inner, { ...op, status: "SUCCESS" });
    });

    const balances = await db.select().from(pots).where(eq(pots.userId, user.id));
    const byId = new Map(balances.map((row) => [row.id, row.cachedBalanceMinor.toString()]));
    expect(byId.get(source.id)).toBe("1800000");
    expect(byId.get(dest.id)).toBe("200000");

    const entries = await db.select().from(activities).where(eq(activities.userId, user.id));
    expect(entries.filter((entry) => entry.type === "DEPOSIT")).toHaveLength(1);
    expect(entries.filter((entry) => entry.type === "AUTO_ALLOCATION")).toHaveLength(1);

    await db.delete(users).where(eq(users.id, user.id));
  });
});
