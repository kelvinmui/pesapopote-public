/**
 * Savings-rule domain helpers (MVP: percentage allocation rule).
 */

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
