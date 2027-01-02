import { describe, expect, it } from "vitest";
import { holdingValueForYear } from "@/lib/investments";

describe("holdingValueForYear", () => {
  const snaps = [
    { year: 2024, value: 100 },
    { year: 2026, value: 150 },
  ];

  it("returns the snapshot for the exact year", () => {
    expect(holdingValueForYear(snaps, 2026, null)).toBe(150);
  });

  it("carries the most recent earlier snapshot forward", () => {
    expect(holdingValueForYear(snaps, 2027, null)).toBe(150);
    expect(holdingValueForYear(snaps, 2025, null)).toBe(100);
  });

  it("returns 0 before the first snapshot", () => {
    expect(holdingValueForYear(snaps, 2023, null)).toBe(0);
  });

  it("returns 0 with no snapshots", () => {
    expect(holdingValueForYear([], 2026, null)).toBe(0);
  });

  it("returns 0 from closedYear onward, carries before it", () => {
    expect(holdingValueForYear(snaps, 2027, 2027)).toBe(0);
    expect(holdingValueForYear(snaps, 2028, 2027)).toBe(0);
    expect(holdingValueForYear(snaps, 2026, 2027)).toBe(150);
  });
});
