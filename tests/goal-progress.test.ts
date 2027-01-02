import { describe, expect, it } from "vitest";
import { resolveGoalProgress, type GoalContext, type GoalLike } from "@/lib/goal-progress";

const ctx: GoalContext = {
  categoryTotals: new Map([["cat1", 5000]]),
  investmentValue: 110000,
  investmentPrevValue: 100000,
  yearExpenses: 80000,
  budgetTotal: 96000,
  deposits: 24000,
};

function goal(partial: Partial<GoalLike>): GoalLike {
  return {
    type: "NUMERIC",
    linkKind: "NONE",
    linkCategoryId: null,
    targetAmount: null,
    targetPercent: null,
    currentAmount: null,
    milestones: [],
    ...partial,
  };
}

describe("resolveGoalProgress", () => {
  it("BUDGET_CAP is reached while under budget", () => {
    const p = resolveGoalProgress(goal({ linkKind: "BUDGET_CAP" }), ctx);
    expect(p.current).toBe(80000);
    expect(p.target).toBe(96000);
    expect(p.reached).toBe(true);
    expect(p.inverted).toBe(true);
  });

  it("BUDGET_CAP is not reached when over budget", () => {
    const over = { ...ctx, yearExpenses: 100000 };
    const p = resolveGoalProgress(goal({ linkKind: "BUDGET_CAP" }), over);
    expect(p.reached).toBe(false);
    expect(p.pct).toBe(100);
  });

  it("BUDGET_CAP with no budgets is not reached", () => {
    const empty = { ...ctx, budgetTotal: 0 };
    const p = resolveGoalProgress(goal({ linkKind: "BUDGET_CAP" }), empty);
    expect(p.reached).toBe(false);
  });

  it("NET_WORTH_GROWTH computes YoY percent", () => {
    const p = resolveGoalProgress(
      goal({ linkKind: "NET_WORTH_GROWTH", targetPercent: 8 }),
      ctx,
    );
    expect(p.current).toBeCloseTo(10);
    expect(p.target).toBe(8);
    expect(p.reached).toBe(true);
    expect(p.unit).toBe("percent");
  });

  it("NET_WORTH_GROWTH with zero previous value is not reached", () => {
    const fresh = { ...ctx, investmentPrevValue: 0 };
    const p = resolveGoalProgress(
      goal({ linkKind: "NET_WORTH_GROWTH", targetPercent: 8 }),
      fresh,
    );
    expect(p.current).toBe(0);
    expect(p.reached).toBe(false);
  });

  it("DEPOSITS sums portfolio-linked transactions", () => {
    const p = resolveGoalProgress(
      goal({ linkKind: "DEPOSITS", targetAmount: 20000 }),
      ctx,
    );
    expect(p.current).toBe(24000);
    expect(p.reached).toBe(true);
  });

  it("existing kinds still work", () => {
    expect(
      resolveGoalProgress(
        goal({ linkKind: "CATEGORY", linkCategoryId: "cat1", targetAmount: 4000 }),
        ctx,
      ).reached,
    ).toBe(true);
    expect(
      resolveGoalProgress(
        goal({ linkKind: "INVESTMENT_TOTAL", targetAmount: 200000 }),
        ctx,
      ).reached,
    ).toBe(false);
    expect(
      resolveGoalProgress(
        goal({ linkKind: "NONE", targetAmount: 100, currentAmount: 100 }),
        ctx,
      ).reached,
    ).toBe(true);
  });

  it("CHECKLIST counts milestones", () => {
    const p = resolveGoalProgress(
      goal({ type: "CHECKLIST", milestones: [{ done: true }, { done: false }] }),
      ctx,
    );
    expect(p.pct).toBe(50);
    expect(p.reached).toBe(false);
    expect(p.unit).toBe("count");
  });
});
