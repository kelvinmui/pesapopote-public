import { describe, expect, it } from "vitest";

import {
  amountRemainingMinor,
  assertFutureUnlockDate,
  isGoalReached,
  isPotLocked,
  nairobiDateToUtc,
  targetProgressPercent,
} from "./pots";

describe("targetProgressPercent", () => {
  it("rounds 47,500 / 150,000 to 32%", () => {
    expect(targetProgressPercent(4_750_000n, 15_000_000n)).toBe(32);
  });

  it("shows 20% for 30,000 / 150,000", () => {
    expect(targetProgressPercent(3_000_000n, 15_000_000n)).toBe(20);
  });

  it("rejects a non-positive target", () => {
    expect(() => targetProgressPercent(100n, 0n)).toThrow();
  });
});

describe("amountRemainingMinor / isGoalReached", () => {
  it("computes KES 102,500 remaining for the laptop example", () => {
    expect(amountRemainingMinor(4_750_000n, 15_000_000n)).toBe(10_250_000n);
  });

  it("clamps at zero once the goal is reached", () => {
    expect(amountRemainingMinor(16_000_000n, 15_000_000n)).toBe(0n);
    expect(isGoalReached(15_000_000n, 15_000_000n)).toBe(true);
    expect(isGoalReached(4_750_000n, 15_000_000n)).toBe(false);
  });
});

describe("isPotLocked", () => {
  const unlockAt = new Date("2027-01-05T00:00:00Z");

  it("locks before unlock and releases at the boundary", () => {
    expect(
      isPotLocked("LOCKED", unlockAt, new Date("2026-08-10T00:00:00Z")),
    ).toBe(true);
    expect(isPotLocked("LOCKED", unlockAt, unlockAt)).toBe(false);
  });

  it("never locks flexible or target pots", () => {
    const now = new Date("2026-08-10T00:00:00Z");
    expect(isPotLocked("FLEXIBLE", null, now)).toBe(false);
    expect(isPotLocked("TARGET", null, now)).toBe(false);
  });
});

describe("nairobiDateToUtc", () => {
  it("maps a Nairobi midnight to 21:00Z the previous day", () => {
    expect(nairobiDateToUtc("2027-01-05").toISOString()).toBe(
      "2027-01-04T21:00:00.000Z",
    );
  });

  it("rejects malformed or impossible dates", () => {
    expect(() => nairobiDateToUtc("05-01-2027")).toThrow();
    expect(() => nairobiDateToUtc("2026-02-30")).toThrow();
  });

  it("requires a future unlock date", () => {
    const now = new Date("2026-08-10T00:00:00Z");
    expect(() =>
      assertFutureUnlockDate(new Date("2026-08-09T00:00:00Z"), now),
    ).toThrow();
    expect(() =>
      assertFutureUnlockDate(new Date("2026-08-11T00:00:00Z"), now),
    ).not.toThrow();
  });
});
