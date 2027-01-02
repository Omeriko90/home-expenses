import { describe, expect, it } from "vitest";
import { diffMilestones } from "@/lib/goal-milestones";

const existing = [
  { id: "a", title: "Read a book" },
  { id: "b", title: "Run 5k" },
];

describe("diffMilestones", () => {
  it("renames in place, preserving the id", () => {
    const d = diffMilestones(existing, [
      { id: "a", title: "Read two books" },
      { id: "b", title: "Run 5k" },
    ]);
    expect(d.toUpdate).toEqual([{ id: "a", title: "Read two books" }]);
    expect(d.toDelete).toEqual([]);
    expect(d.toCreate).toEqual([]);
  });

  it("deletes rows missing from the input", () => {
    const d = diffMilestones(existing, [{ id: "b", title: "Run 5k" }]);
    expect(d.toDelete).toEqual(["a"]);
  });

  it("creates rows without an id, trimming and skipping blanks", () => {
    const d = diffMilestones(existing, [
      { id: "a", title: "Read a book" },
      { id: "b", title: "Run 5k" },
      { title: "  New one  " },
      { title: "   " },
    ]);
    expect(d.toCreate).toEqual([{ title: "New one" }]);
    expect(d.toDelete).toEqual([]);
    expect(d.toUpdate).toEqual([]);
  });

  it("ignores unknown ids", () => {
    const d = diffMilestones(existing, [
      { id: "zzz", title: "Injected" },
      { id: "a", title: "Read a book" },
      { id: "b", title: "Run 5k" },
    ]);
    expect(d.toUpdate).toEqual([]);
    expect(d.toDelete).toEqual([]);
    expect(d.toCreate).toEqual([]);
  });
});
