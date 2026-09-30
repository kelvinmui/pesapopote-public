import { describe, expect, it } from "vitest";

import { parseTargetDate, weeklyPace } from "./pacing";

const NOW = new Date("2026-09-12T12:00:00Z");

describe("weeklyPace", () => {
  it("spreads the remainder evenly, rounding up", () => {
    // KES 102,500 over 26 weeks -> 3,942.31/week -> 3,942.31... check ceil:
    // 10,250,000 minor / 26 = 394230.76... -> 394231 minor.
    const due = new Date(NOW.getTime() + 182 * 24 * 60 * 60 * 1_000);
    const pace = weeklyPace(10_250_000n, due, NOW);
    expect(pace?.weeksLeft).toBe(26);
    expect(pace?.weeklyMinor).toBe(394_231n);
  });

  it("requires at least one week and returns null when done or overdue", () => {
    const soon = new Date(NOW.getTime() + 2 * 24 * 60 * 60 * 1_000);
    expect(weeklyPace(1_000n, soon, NOW)?.weeksLeft).toBe(1);
    expect(weeklyPace(1_000n, soon, NOW)?.weeklyMinor).toBe(1_000n);
    expect(weeklyPace(0n, soon, NOW)).toBeNull();
    expect(weeklyPace(1_000n, NOW, NOW)).toBeNull();
    expect(weeklyPace(1_000n, new Date(NOW.getTime() - 1_000), NOW)).toBeNull();
  });
});

describe("parseTargetDate", () => {
  it("parses valid dates and rejects the rest", () => {
    expect(parseTargetDate("2027-03-15")?.toISOString()).toBe("2027-03-15T23:59:59.000Z");
    expect(parseTargetDate(null)).toBeNull();
    expect(parseTargetDate("15-03-2027")).toBeNull();
    expect(parseTargetDate("2027-02-30")).toBeNull();
  });
});
