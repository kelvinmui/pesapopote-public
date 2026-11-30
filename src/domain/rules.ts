/**
 * Savings-rule domain helpers (percentage allocation rule, payday rule).
 */

import { formatMinorUnitsKES } from "./money";

/** Applies to percentage rules; payday rules are not limited. */
export const MAX_ACTIVE_RULES_PER_USER = 1;

export function assertValidPercentageBps(percentageBps: unknown): number {
  if (
    typeof percentageBps !== "number" ||
    !Number.isInteger(percentageBps) ||
    percentageBps < 1 ||
    percentageBps > 10_000
  ) {
    throw new Error("Percentage must be a whole number between 1 and 10000 basis points.");
  }
  return percentageBps;
}

/**
 * Human sentence for the rule card, e.g. "Save 10% of deposits → Emergency Fund".
 * `percentageBps` 1000 -> "10%"; 1050 -> "10.5%".
 */
export function describePercentageRule(
  percentageBps: number,
  destinationName: string,
): string {
  const whole = Math.floor(percentageBps / 100);
  const remainder = percentageBps % 100;
  const percent =
    remainder === 0 ? `${whole}%` : `${whole}.${remainder.toString().padStart(2, "0").replace(/0$/, "")}%`;
  return `Save ${percent} of deposits → ${destinationName}`;
}

/** e.g. "Save KES 5,000 on day 25 of every month → Emergency Fund". */
export function describePaydayRule(
  amountMinor: bigint,
  dayOfMonth: number,
  destinationName: string,
): string {
  return `Save ${formatMinorUnitsKES(amountMinor)} on day ${dayOfMonth} of every month → ${destinationName}`;
}
