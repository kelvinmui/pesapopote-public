import { describe, expect, it } from "vitest";

import { nairobiMonthDay, streakWeeks } from "./schedule";

// Nairobi wall-clock time (UTC+3) to an instant.
const eat = (value: string) => new Date(`${value}+03:00`);

describe("nairobiMonthDay", () => {
  it("uses the Nairobi calendar, not UTC", () => {
    // 22:30 UTC on 31 Dec is already 01:30 on 1 Jan in Nairobi.
    expect(nairobiMonthDay(new Date("2026-12-31T22:30:00Z"))).toEqual({ month: "2027-01", day: 1 });
    expect(nairobiMonthDay(eat("2026-11-24T00:00:00"))).toEqual({ month: "2026-11", day: 24 });
    expect(nairobiMonthDay(eat("2026-11-23T23:59:59"))).toEqual({ month: "2026-11", day: 23 });
  });
});

describe("streakWeeks", () => {
  // 2026-11-24 is a Tuesday; its ISO week runs Mon 23 Nov – Sun 29 Nov.
  const now = eat("2026-11-24T12:00:00");

  it("is zero with no deposits", () => {
    expect(streakWeeks([], now)).toBe(0);
  });

  it("counts the current week", () => {
    expect(streakWeeks([eat("2026-11-23T00:00:00")], now)).toBe(1);
  });

  it("splits weeks at Monday 00:00 Nairobi time", () => {
    // Sunday 23:59:59 belongs to the previous week, Monday 00:00 to this one.
    expect(streakWeeks([eat("2026-11-22T23:59:59"), eat("2026-11-23T00:00:00")], now)).toBe(2);
    // Monday 00:30 Nairobi is still Sunday in UTC; it must count as this week.
    expect(streakWeeks([eat("2026-11-23T00:30:00")], eat("2026-11-29T23:59:59"))).toBe(1);
  });

  it("keeps last week's streak alive until this week has a deposit", () => {
    expect(streakWeeks([eat("2026-11-18T09:00:00"), eat("2026-11-11T09:00:00")], now)).toBe(2);
  });

  it("stops at a gap and ignores several deposits in one week", () => {
    const deposits = [
      eat("2026-11-24T08:00:00"),
      eat("2026-11-23T08:00:00"),
      eat("2026-11-17T08:00:00"),
      // no deposit in the week of 9 Nov
      eat("2026-11-03T08:00:00"),
    ];
    expect(streakWeeks(deposits, now)).toBe(2);
  });

  it("is zero when the latest deposit is two or more weeks old", () => {
    expect(streakWeeks([eat("2026-11-10T08:00:00")], now)).toBe(0);
  });

  it("continues across a year boundary", () => {
    // Weeks of Mon 21 Dec 2026, Mon 28 Dec 2026 (spans New Year), Mon 4 Jan 2027.
    const deposits = [eat("2026-12-22T10:00:00"), eat("2027-01-01T10:00:00"), eat("2027-01-05T10:00:00")];
    expect(streakWeeks(deposits, eat("2027-01-06T10:00:00"))).toBe(3);
  });
});
