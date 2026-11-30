import { describe, expect, it } from "vitest";

import { assertValidPercentageBps, describePaydayRule, describePercentageRule } from "./rules";

describe("assertValidPercentageBps", () => {
  it("accepts 1..10000", () => {
    expect(assertValidPercentageBps(1_000)).toBe(1_000);
    expect(assertValidPercentageBps(10_000)).toBe(10_000);
  });

  it("rejects out-of-range and non-integer values", () => {
    expect(() => assertValidPercentageBps(0)).toThrow();
    expect(() => assertValidPercentageBps(10_001)).toThrow();
    expect(() => assertValidPercentageBps(10.5)).toThrow();
    expect(() => assertValidPercentageBps("1000")).toThrow();
  });
});

describe("describePercentageRule", () => {
  it("describes the rule card sentence", () => {
    expect(describePercentageRule(1_000, "Emergency Fund")).toBe(
      "Save 10% of deposits → Emergency Fund",
    );
  });
});

describe("describePaydayRule", () => {
  it("describes the rule card sentence", () => {
    expect(describePaydayRule(500_000n, 25, "Emergency Fund")).toBe(
      "Save KES 5,000 on day 25 of every month → Emergency Fund",
    );
  });
});
