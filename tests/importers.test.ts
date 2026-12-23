import { describe, it, expect } from "vitest";
import { parseImportDate } from "@/lib/importers/dates";

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));

describe("parseImportDate", () => {
  it("parses ISO dates as yyyy-mm-dd", () => {
    expect(parseImportDate("2023-05-04", 2026)).toEqual(utc(2023, 5, 4));
  });

  it("parses ISO datetimes date-only", () => {
    expect(parseImportDate("2023-05-04T10:30:00Z", 2026)).toEqual(utc(2023, 5, 4));
  });

  it("parses dd/mm/yyyy", () => {
    expect(parseImportDate("04/05/2023", 2026)).toEqual(utc(2023, 5, 4));
  });

  it("parses d.m.yy", () => {
    expect(parseImportDate("4.5.23", 2026)).toEqual(utc(2023, 5, 4));
  });

  it("parses dd/mm/yyyy with a trailing time", () => {
    expect(parseImportDate("04/05/2023 13:22", 2026)).toEqual(utc(2023, 5, 4));
  });

  it("parses dd-mm-yyyy with dashes", () => {
    expect(parseImportDate("04-05-2023", 2026)).toEqual(utc(2023, 5, 4));
  });

  it("parses integer Excel serials", () => {
    expect(parseImportDate(45050, 2026)).toEqual(utc(2023, 5, 4));
  });

  it("truncates fractional Excel serials to the day", () => {
    expect(parseImportDate(45050.5573, 2026)).toEqual(utc(2023, 5, 4));
  });

  it("rejects impossible dd-mm values instead of mislabeling", () => {
    expect(parseImportDate("13/13/2023", 2026)).toEqual(utc(2026, 1, 1));
  });

  it("falls back to Jan 1 of the fallback year for garbage", () => {
    expect(parseImportDate("not a date", 2026)).toEqual(utc(2026, 1, 1));
    expect(parseImportDate(null, 2026)).toEqual(utc(2026, 1, 1));
  });
});
