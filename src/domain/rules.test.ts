import { describe, expect, it } from "vitest";

import { assertValidPercentageBps, describePercentageRule } from "./rules";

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
