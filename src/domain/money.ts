/**
 * Integer-only KES money helpers.
 *
 * All amounts are KES minor units (`bigint`). No value here passes through a
 * JavaScript `number`, so cent-level precision is preserved end to end.
 *
 * Rounding rule (documented per product-spec §49): percentage allocations use
 * `floor(amountMinor * basisPoints / 10_000)`. Any fractional-cent remainder
 * stays in the explicitly selected source Pot.
 */

export const MINOR_UNITS_PER_KES = 100n;

/** Largest accepted amount: KES 999,999,999,999.99 in minor units. */
export const MAX_AMOUNT_MINOR = 99_999_999_999_999n;

const AMOUNT_PATTERN = /^(\d{1,12})(?:\.(\d{1,2}))?$/;

export function parseKesToMinorUnits(input: string): bigint {
  const normalized = input.trim().replace(/[\s,]/g, "").replace(/^KES/i, "");
  const match = AMOUNT_PATTERN.exec(normalized);
  if (!match) {
    throw new Error(
      "Enter a valid amount, for example 5000 or 150000.50. Only up to 2 decimals are allowed.",
    );
  }
  const shillings = BigInt(match[1] ?? "0");
  const cents = BigInt((match[2] ?? "").padEnd(2, "0") || "0");
  const minor = shillings * MINOR_UNITS_PER_KES + cents;
  if (minor <= 0n) {
    throw new Error("Amount must be greater than zero.");
  }
  if (minor > MAX_AMOUNT_MINOR) {
    throw new Error("Amount is larger than the maximum supported value.");
  }
  return minor;
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function formatMinorUnitsKES(amountMinor: bigint): string {
  const negative = amountMinor < 0n;
  const absolute = negative ? -amountMinor : amountMinor;
  const shillings = absolute / MINOR_UNITS_PER_KES;
  const cents = absolute % MINOR_UNITS_PER_KES;
  const grouped = groupThousands(shillings.toString());
  const suffix =
    cents === 0n ? "" : `.${cents.toString().padStart(2, "0")}`;
  return `${negative ? "-" : ""}KES ${grouped}${suffix}`;
}

export type PercentageSplit = {
  /** Amount routed to the rule destination (floored). */
  allocationMinor: bigint;
  /** Amount that stays in the source Pot. */
  remainderMinor: bigint;
};

export function calculatePercentageAllocation(
  amountMinor: bigint,
  percentageBps: number,
): PercentageSplit {
  if (!Number.isSafeInteger(percentageBps) || percentageBps < 0 || percentageBps > 10_000) {
    throw new Error("Percentage must be between 0 and 10000 basis points.");
  }
  if (amountMinor < 0n) {
    throw new Error("Amount must not be negative.");
  }
  const allocationMinor =
    (amountMinor * BigInt(percentageBps)) / 10_000n;
  return { allocationMinor, remainderMinor: amountMinor - allocationMinor };
}
