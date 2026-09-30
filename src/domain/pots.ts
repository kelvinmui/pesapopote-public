/**
 * Pot domain helpers shared by the API and (via JSON) the mobile client.
 *
 * Locked-state derivation follows the schema convention: lock is derived from
 * `type` + `unlockAt`, never from a persisted LOCKED status. Goal-reached is
 * derived from balance vs target; a Target Pot stays usable after its goal.
 */

export type PotType = "FLEXIBLE" | "TARGET" | "LOCKED";

/** Nairobi is UTC+3 year-round (no DST). */
const NAIROBI_OFFSET_MS = 3 * 60 * 60 * 1_000;

export function isPotLocked(
  type: PotType,
  unlockAt: Date | null,
  now: Date = new Date(),
): boolean {
  if (type !== "LOCKED" || unlockAt === null) {
    return false;
  }
  return now.getTime() < unlockAt.getTime();
}

/**
 * Progress as a whole-number percent, rounded to the nearest integer.
 * Example: 47,500 / 150,000 = 31.67% -> 32%.
 */
export function targetProgressPercent(
  balanceMinor: bigint,
  targetMinor: bigint,
): number {
  if (targetMinor <= 0n) {
    throw new Error("Target amount must be greater than zero.");
  }
  if (balanceMinor < 0n) {
    throw new Error("Balance must not be negative.");
  }
  // tenths of a percent, then round half up: (balance*1000/target + 5) / 10
  const tenths = (balanceMinor * 1000n) / targetMinor;
  const rounded = (tenths + 5n) / 10n;
  return Number(rounded);
}

export function amountRemainingMinor(
  balanceMinor: bigint,
  targetMinor: bigint,
): bigint {
  const remaining = targetMinor - balanceMinor;
  return remaining > 0n ? remaining : 0n;
}

export function isGoalReached(
  balanceMinor: bigint,
  targetMinor: bigint | null,
): boolean {
  if (targetMinor === null) {
    return false;
  }
  return balanceMinor >= targetMinor;
}

/**
 * Interpret a user-picked calendar date as midnight in Africa/Nairobi and
 * return the absolute UTC instant. Conversion happens once at the boundary;
 * everything downstream stores the UTC timestamp.
 */
export function nairobiDateToUtc(dateInput: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateInput.trim());
  if (!match) {
    throw new Error("Date must use the YYYY-MM-DD format.");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new Error("Date is not a valid calendar date.");
  }
  const utcMidnight = Date.UTC(year, month - 1, day);
  const roundTrip = new Date(utcMidnight);
  if (
    roundTrip.getUTCFullYear() !== year ||
    roundTrip.getUTCMonth() !== month - 1 ||
    roundTrip.getUTCDate() !== day
  ) {
    throw new Error("Date is not a valid calendar date.");
  }
  return new Date(utcMidnight - NAIROBI_OFFSET_MS);
}

export function assertFutureUnlockDate(unlockAt: Date, now: Date = new Date()): void {
  if (unlockAt.getTime() <= now.getTime()) {
    throw new Error("Unlock date must be in the future.");
  }
}
