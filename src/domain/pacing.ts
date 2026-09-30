/**
 * Goal-pace helpers (read-only savings guidance).
 *
 * Given a remaining amount and a due date, recommends a weekly saving pace
 * using integer arithmetic only: weekly = ceil(remaining / weeksLeft), where
 * weeksLeft = ceil(daysLeft / 7) with a minimum of 1. Rounding up means the
 * user arrives slightly early rather than slightly late.
 */

export type Pace = {
  weeklyMinor: bigint;
  weeksLeft: number;
  daysLeft: number;
};

const DAY_MS = 24 * 60 * 60 * 1_000;

export function weeklyPace(
  remainingMinor: bigint,
  dueDate: Date,
  now: Date = new Date(),
): Pace | null {
  if (remainingMinor <= 0n) {
    return null;
  }
  const daysLeft = Math.ceil((dueDate.getTime() - now.getTime()) / DAY_MS);
  if (!Number.isSafeInteger(daysLeft) || daysLeft <= 0) {
    return null;
  }
  const weeksLeft = Math.max(1, Math.ceil(daysLeft / 7));
  const weeklyMinor = (remainingMinor + BigInt(weeksLeft) - 1n) / BigInt(weeksLeft);
  return { weeklyMinor, weeksLeft, daysLeft };
}

/** Parse an optional YYYY-MM-DD target date to a UTC instant (end of day). */
export function parseTargetDate(dateInput: string | null): Date | null {
  if (!dateInput) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateInput.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const instant = new Date(Date.UTC(year, month - 1, day, 23, 59, 59));
  if (
    instant.getUTCFullYear() !== year ||
    instant.getUTCMonth() !== month - 1 ||
    instant.getUTCDate() !== day
  ) {
    return null;
  }
  return instant;
}
