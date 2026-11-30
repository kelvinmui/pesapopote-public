import { and, eq, isNull, lte, ne, or } from "drizzle-orm";

import { nairobiMonthDay } from "../../src/domain/schedule";
import { getDatabase } from "../../src/server/db/client";
import { savingsRules } from "../../src/server/db/schema";
import { loadUserKeypair, readSacBalanceMinor } from "../../src/server/stellar/wallets";
import { depositToPot } from "./app";

/**
 * Payday rules: move a fixed amount from the wallet into a pot once a month,
 * on or after the rule's day (Africa/Nairobi).
 *
 * - The deposit goes through `depositToPot`, the same path as Add Money. The
 *   contract applies the active percentage rule to every deposit, so the
 *   Autopilot split applies to payday deposits too (unless the payday pot is
 *   the split's destination): the pot gets a PAYDAY_DEPOSIT for its share and
 *   the destination an AUTO_ALLOCATION, in one transaction.
 * - Never twice a month: a rule is claimed by writing the month into
 *   `last_run_month` (one conditional UPDATE) before any money moves. The
 *   claim survives restarts and stays when the outcome is uncertain (202 or
 *   a 5xx/crash); `pnpm reconcile` finishes submitted deposits. Only a 4xx,
 *   where nothing was submitted, releases the claim for the next pass.
 * - Not enough money in the wallet: nothing is claimed or recorded, and the
 *   rule is tried again on the next pass, until the month ends.
 */

export async function walletBalanceMinor(userId: string): Promise<bigint> {
  return readSacBalanceMinor((await loadUserKeypair(userId)).publicKey());
}

export async function runPaydayRules(
  now: Date = new Date(),
  deps = { balanceOf: walletBalanceMinor, deposit: depositToPot },
) {
  const db = getDatabase();
  const { month, day } = nairobiMonthDay(now);
  const unclaimed = or(isNull(savingsRules.lastRunMonth), ne(savingsRules.lastRunMonth, month));
  const due = await db
    .select()
    .from(savingsRules)
    .where(
      and(
        eq(savingsRules.type, "FIXED"),
        eq(savingsRules.active, true),
        lte(savingsRules.dayOfMonth, day),
        unclaimed,
      ),
    );

  const summary = { due: due.length, deposited: 0, processing: 0, skipped: 0, failed: 0 };
  for (const rule of due) {
    try {
      const amountMinor = rule.fixedAmountMinor;
      if (amountMinor === null || (await deps.balanceOf(rule.userId)) < amountMinor) {
        summary.skipped += 1;
        continue;
      }
      const claimed = await db
        .update(savingsRules)
        .set({ lastRunMonth: month, updatedAt: now })
        .where(and(eq(savingsRules.id, rule.id), eq(savingsRules.active, true), unclaimed))
        .returning({ id: savingsRules.id });
      if (!claimed[0]) {
        continue; // another pass got there first, or the rule was switched off
      }
      const result = await deps.deposit(db, rule.userId, rule.destinationPotId, amountMinor, "PAYDAY_DEPOSIT");
      if (result.status === 200) {
        summary.deposited += 1;
      } else if (result.status === 202) {
        summary.processing += 1;
      } else {
        summary.failed += 1;
        if (result.status < 500) {
          await db
            .update(savingsRules)
            .set({ lastRunMonth: rule.lastRunMonth })
            .where(eq(savingsRules.id, rule.id));
        }
        process.stderr.write(`payday: rule ${rule.id} not deposited: ${JSON.stringify(result.body)}\n`);
      }
    } catch (error) {
      summary.failed += 1;
      process.stderr.write(
        `payday: rule ${rule.id} failed: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
  }
  return summary;
}

/** Run once now and then hourly. Called from `index.ts` only, never in tests. */
export function startPaydayScheduler(): NodeJS.Timeout {
  const tick = () => {
    runPaydayRules().catch((error: unknown) => {
      process.stderr.write(`payday: pass failed: ${error instanceof Error ? error.message : String(error)}\n`);
    });
  };
  tick();
  return setInterval(tick, 60 * 60 * 1_000);
}
