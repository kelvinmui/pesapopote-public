import { describe, expect, it } from "vitest";

import {
  calculatePercentageAllocation,
  formatMinorUnitsKES,
  parseKesToMinorUnits,
} from "./money";

describe("parseKesToMinorUnits", () => {
  it("parses whole shillings to minor units", () => {
    expect(parseKesToMinorUnits("5000")).toBe(500_000n);
    expect(parseKesToMinorUnits("150,000")).toBe(15_000_000n);
  });

  it("parses decimal input without floating point", () => {
    expect(parseKesToMinorUnits("150000.50")).toBe(15_000_050n);
    expect(parseKesToMinorUnits("0.10")).toBe(10n);
  });

  it("rejects zero, negative, and malformed amounts", () => {
    expect(() => parseKesToMinorUnits("0")).toThrow();
    expect(() => parseKesToMinorUnits("-500")).toThrow();
    expect(() => parseKesToMinorUnits("12.345")).toThrow();
    expect(() => parseKesToMinorUnits("abc")).toThrow();
    expect(() => parseKesToMinorUnits("")).toThrow();
  });
});

describe("formatMinorUnitsKES", () => {
  it("formats with thousand separators and no float math", () => {
    expect(formatMinorUnitsKES(15_000_000n)).toBe("KES 150,000");
    expect(formatMinorUnitsKES(4_750_000n)).toBe("KES 47,500");
    expect(formatMinorUnitsKES(15_000_050n)).toBe("KES 150,000.50");
    expect(formatMinorUnitsKES(0n)).toBe("KES 0");
  });
});

describe("calculatePercentageAllocation", () => {
  it("allocates 10% of KES 20,000 as KES 2,000", () => {
    const split = calculatePercentageAllocation(2_000_000n, 1_000);
    expect(split.allocationMinor).toBe(200_000n);
    expect(split.remainderMinor).toBe(1_800_000n);
  });

  it("floors fractional cents with remainder in the source pot", () => {
    // 10% of 1 cent floors to 0, remainder keeps the cent.
    const split = calculatePercentageAllocation(1n, 1_000);
    expect(split.allocationMinor).toBe(0n);
    expect(split.remainderMinor).toBe(1n);
  });
});
