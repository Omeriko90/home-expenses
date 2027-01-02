import type { Goal, GoalMilestone } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getPortfolioSummaries } from "@/lib/summary";
import {
  resolveGoalProgress,
  type GoalContext,
  type GoalLike,
} from "@/lib/goal-progress";

export function toGoalLike(
  g: Goal & { milestones: GoalMilestone[] },
): GoalLike {
  return {
    type: g.type,
    linkKind: g.linkKind,
    linkCategoryId: g.linkCategoryId,
    targetAmount: g.targetAmount ? Number(g.targetAmount) : null,
    targetPercent: g.targetPercent ? Number(g.targetPercent) : null,
    currentAmount: g.currentAmount ? Number(g.currentAmount) : null,
    milestones: g.milestones.map((m) => ({ done: m.done })),
  };
}

export async function getGoalContext(
  year: number,
  householdId: string,
): Promise<GoalContext> {
  const [categoryGroups, expenseCategories, budgets, portfolios, depositAgg] =
    await Promise.all([
      prisma.transaction.groupBy({
        by: ["categoryId"],
        where: { householdId, year, portfolioId: null },
        _sum: { amount: true },
      }),
      prisma.category.findMany({
        where: { householdId, type: "EXPENSE" },
        select: { id: true },
      }),
      prisma.budget.findMany({
        where: { year, category: { householdId } },
        select: { monthlyAmount: true },
      }),
      getPortfolioSummaries(year, householdId),
      prisma.transaction.aggregate({
        _sum: { amount: true },
        where: { householdId, year, portfolioId: { not: null } },
      }),
    ]);

  const categoryTotals = new Map(
    categoryGroups.map((r) => [r.categoryId, Number(r._sum.amount ?? 0)]),
  );
  const expenseIds = new Set(expenseCategories.map((c) => c.id));
  let yearExpenses = 0;
  for (const [id, total] of categoryTotals) {
    if (expenseIds.has(id)) yearExpenses += total;
  }

  return {
    categoryTotals,
    investmentValue: portfolios.reduce((s, p) => s + p.value, 0),
    investmentPrevValue: portfolios.reduce((s, p) => s + p.prevValue, 0),
    yearExpenses,
    budgetTotal: budgets.reduce((s, b) => s + Number(b.monthlyAmount) * 12, 0),
    deposits: Number(depositAgg._sum.amount ?? 0),
  };
}

export async function getGoalStats(
  year: number,
  householdId: string,
): Promise<{ reached: number; total: number }> {
  const goals = await prisma.goal.findMany({
    where: { year, householdId },
    include: { milestones: true },
  });
  if (goals.length === 0) return { reached: 0, total: 0 };
  const ctx = await getGoalContext(year, householdId);
  const reached = goals.filter(
    (g) => resolveGoalProgress(toGoalLike(g), ctx).reached,
  ).length;
  return { reached, total: goals.length };
}
