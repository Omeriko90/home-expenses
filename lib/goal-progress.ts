import { yoyPercent } from "@/lib/utils";

export type GoalLike = {
  type: "NUMERIC" | "CHECKLIST";
  linkKind:
    | "NONE"
    | "CATEGORY"
    | "INVESTMENT_TOTAL"
    | "BUDGET_CAP"
    | "NET_WORTH_GROWTH"
    | "DEPOSITS";
  linkCategoryId: string | null;
  targetAmount: number | null;
  targetPercent: number | null;
  currentAmount: number | null;
  milestones: { done: boolean }[];
};

export type GoalContext = {
  categoryTotals: Map<string, number>;
  investmentValue: number;
  investmentPrevValue: number;
  yearExpenses: number;
  budgetTotal: number;
  deposits: number;
};

export type GoalProgress = {
  current: number;
  target: number;
  pct: number;
  reached: boolean;
  unit: "money" | "percent" | "count";
  inverted: boolean;
};

export function resolveGoalProgress(g: GoalLike, ctx: GoalContext): GoalProgress {
  if (g.type === "CHECKLIST") {
    const total = g.milestones.length;
    const done = g.milestones.filter((m) => m.done).length;
    return {
      current: done,
      target: total,
      pct: total > 0 ? (done / total) * 100 : 0,
      reached: total > 0 && done === total,
      unit: "count",
      inverted: false,
    };
  }

  if (g.linkKind === "BUDGET_CAP") {
    const target = ctx.budgetTotal;
    const current = ctx.yearExpenses;
    return {
      current,
      target,
      pct: target > 0 ? Math.min(100, (current / target) * 100) : 0,
      reached: target > 0 && current <= target,
      unit: "money",
      inverted: true,
    };
  }

  if (g.linkKind === "NET_WORTH_GROWTH") {
    const target = g.targetPercent ?? 0;
    const growth = yoyPercent(ctx.investmentValue, ctx.investmentPrevValue);
    const current = growth === null ? 0 : growth * 100;
    return {
      current,
      target,
      pct: target > 0 ? Math.min(100, Math.max(0, (current / target) * 100)) : 0,
      reached: growth !== null && target > 0 && current >= target,
      unit: "percent",
      inverted: false,
    };
  }

  const current =
    g.linkKind === "CATEGORY" && g.linkCategoryId
      ? (ctx.categoryTotals.get(g.linkCategoryId) ?? 0)
      : g.linkKind === "INVESTMENT_TOTAL"
        ? ctx.investmentValue
        : g.linkKind === "DEPOSITS"
          ? ctx.deposits
          : (g.currentAmount ?? 0);
  const target = g.targetAmount ?? 0;
  return {
    current,
    target,
    pct: target > 0 ? Math.min(100, (current / target) * 100) : 0,
    reached: target > 0 && current >= target,
    unit: "money",
    inverted: false,
  };
}
