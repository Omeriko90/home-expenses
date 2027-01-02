import type { PortfolioGroup } from "@prisma/client";
import { prisma } from "@/lib/db";
import { yoyPercent } from "@/lib/utils";
import { currentBillingMonth } from "@/lib/billing";
import { holdingValueForYear } from "@/lib/investments";

export type PortfolioSummary = {
  id: string;
  name: string;
  group: "MAIN" | "KIDS";
  value: number;
  prevValue: number;
  deposits: number;
  change: number;
  changePct: number | null;
  returnPct: number | null; // (value - prevValue) / prevValue — matches the sheet
  holdings: {
    id: string;
    channel: string;
    instrument: string;
    house: string;
    type: string;
    closedYear: number | null;
    value: number;
    prevValue: number;
  }[];
};

export async function getPortfolioSummaries(
  year: number,
  householdId: string,
): Promise<PortfolioSummary[]> {
  const portfolios = await prisma.portfolio.findMany({
    where: { archived: false, householdId },
    orderBy: [{ group: "asc" }, { createdAt: "asc" }],
    include: {
      holdings: { include: { snapshots: true }, orderBy: { createdAt: "asc" } },
    },
  });

  const depositSums = await prisma.transaction.groupBy({
    by: ["portfolioId"],
    where: {
      householdId,
      year,
      portfolioId: { in: portfolios.map((p) => p.id) },
    },
    _sum: { amount: true },
  });
  const depositsByPortfolio = new Map(
    depositSums.map((row) => [row.portfolioId, Number(row._sum.amount ?? 0)]),
  );

  return portfolios.map((p) => {
    let value = 0;
    let prevValue = 0;
    const holdings: PortfolioSummary["holdings"] = [];
    for (const h of p.holdings) {
      const snaps = h.snapshots.map((s) => ({
        year: s.year,
        value: Number(s.value),
      }));
      const cur = holdingValueForYear(snaps, year, h.closedYear);
      const prev = holdingValueForYear(snaps, year - 1, h.closedYear);
      value += cur;
      prevValue += prev;
      if (h.closedYear === null || year < h.closedYear) {
        holdings.push({
          id: h.id,
          channel: h.channel,
          instrument: h.instrument,
          house: h.house,
          type: h.type,
          closedYear: h.closedYear,
          value: cur,
          prevValue: prev,
        });
      }
    }
    const deposits = depositsByPortfolio.get(p.id) ?? 0;
    const change = value - prevValue;
    return {
      id: p.id,
      name: p.name,
      group: p.group,
      value,
      prevValue,
      deposits,
      change,
      changePct: yoyPercent(value, prevValue),
      returnPct: yoyPercent(value, prevValue),
      holdings,
    };
  });
}

export type CategorySpendRow = {
  categoryId: string;
  name: string;
  color: string | null;
  current: number;
  previous: number;
  change: number;
  changePct: number | null;
};

/** Per-category expense totals for `year` vs `year-1`. */
export async function getCategorySpend(
  year: number,
  householdId: string,
): Promise<CategorySpendRow[]> {
  const categories = await prisma.category.findMany({
    where: { type: "EXPENSE", householdId },
    select: { id: true, name: true, color: true },
  });

  const [cur, prev] = await Promise.all([
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: { year, householdId },
      _sum: { amount: true },
    }),
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: { year: year - 1, householdId },
      _sum: { amount: true },
    }),
  ]);

  const curMap = new Map(cur.map((r) => [r.categoryId, Number(r._sum.amount ?? 0)]));
  const prevMap = new Map(prev.map((r) => [r.categoryId, Number(r._sum.amount ?? 0)]));

  return categories
    .map((c) => {
      const current = curMap.get(c.id) ?? 0;
      const previous = prevMap.get(c.id) ?? 0;
      return {
        categoryId: c.id,
        name: c.name,
        color: c.color,
        current,
        previous,
        change: current - previous,
        changePct: yoyPercent(current, previous),
      };
    })
    .filter((r) => r.current !== 0 || r.previous !== 0)
    .sort((a, b) => b.current - a.current);
}

export type BudgetActuals = {
  mode: "month" | "average";
  month: number;
  byCategory: Record<string, number>;
};

export async function getBudgetActuals(
  year: number,
  householdId: string,
  debitDay: number = 1,
): Promise<BudgetActuals> {
  const now = currentBillingMonth(debitDay);
  const isCurrentYear = year === now.year;
  const month = now.month;

  const grouped = await prisma.transaction.groupBy({
    by: ["categoryId"],
    where: { householdId, year, ...(isCurrentYear ? { month } : {}) },
    _sum: { amount: true },
  });

  const byCategory: Record<string, number> = {};
  for (const r of grouped) {
    const total = Number(r._sum.amount ?? 0);
    byCategory[r.categoryId] = isCurrentYear ? total : total / 12;
  }

  return { mode: isCurrentYear ? "month" : "average", month, byCategory };
}

export type CategoryMonthlySpend = {
  /** 12 entries, index 0 = January; 0 when the month has no transactions. */
  current: number[];
  previous: number[];
};

/** Per-month expense totals for one category, `year` vs `year-1`. */
export async function getCategoryMonthlySpend(
  categoryId: string,
  year: number,
  householdId: string,
): Promise<CategoryMonthlySpend> {
  const rows = await prisma.transaction.groupBy({
    by: ["year", "month"],
    where: { categoryId, householdId, year: { in: [year, year - 1] } },
    _sum: { amount: true },
  });

  const current = Array<number>(12).fill(0);
  const previous = Array<number>(12).fill(0);
  for (const r of rows) {
    const target = r.year === year ? current : previous;
    target[r.month - 1] = Number(r._sum.amount ?? 0);
  }
  return { current, previous };
}

export type MonthlyCategorySpend = {
  /** Expense categories with spend in `year`, sorted by total descending. */
  categories: {
    categoryId: string;
    name: string;
    color: string | null;
    total: number;
  }[];
  /** 12 entries, index 0 = January; byMonth[m][categoryId] = spend in `year`. */
  byMonth: Record<string, number>[];
  /** Total household spend per month, 12 entries each. */
  totalsCurrent: number[];
  totalsPrevious: number[];
};

/** Per-month expense totals for all categories, `year` vs `year-1`. */
export async function getMonthlyCategorySpend(
  year: number,
  householdId: string,
): Promise<MonthlyCategorySpend> {
  const [categories, rows] = await Promise.all([
    prisma.category.findMany({
      where: { type: "EXPENSE", householdId },
      select: { id: true, name: true, color: true },
    }),
    prisma.transaction.groupBy({
      by: ["categoryId", "year", "month"],
      where: { householdId, year: { in: [year, year - 1] } },
      _sum: { amount: true },
    }),
  ]);

  const expenseIds = new Map(categories.map((c) => [c.id, c]));
  const byMonth: Record<string, number>[] = Array.from({ length: 12 }, () => ({}));
  const totalsCurrent = Array<number>(12).fill(0);
  const totalsPrevious = Array<number>(12).fill(0);
  const totals = new Map<string, number>();

  for (const r of rows) {
    if (!expenseIds.has(r.categoryId)) continue;
    const amount = Number(r._sum.amount ?? 0);
    const m = r.month - 1;
    if (r.year === year) {
      byMonth[m][r.categoryId] = (byMonth[m][r.categoryId] ?? 0) + amount;
      totalsCurrent[m] += amount;
      totals.set(r.categoryId, (totals.get(r.categoryId) ?? 0) + amount);
    } else {
      totalsPrevious[m] += amount;
    }
  }

  const kept = categories
    .map((c) => ({
      categoryId: c.id,
      name: c.name,
      color: c.color,
      total: totals.get(c.id) ?? 0,
    }))
    .filter((c) => c.total !== 0)
    .sort((a, b) => b.total - a.total);

  // Months without transactions chart as 0 rather than a broken line.
  for (const m of byMonth) {
    for (const c of kept) m[c.categoryId] ??= 0;
  }

  return { categories: kept, byMonth, totalsCurrent, totalsPrevious };
}

export type YearlyInvestmentTotal = {
  year: number;
  type: string;
  group: PortfolioGroup;
  total: number;
};

export async function getYearlyInvestmentTotals(
  householdId: string,
): Promise<YearlyInvestmentTotal[]> {
  const holdings = await prisma.holding.findMany({
    where: { portfolio: { householdId, archived: false } },
    select: {
      type: true,
      closedYear: true,
      portfolio: { select: { group: true } },
      snapshots: { select: { year: true, value: true } },
    },
  });

  const allYears = holdings.flatMap((h) => h.snapshots.map((s) => s.year));
  if (allYears.length === 0) return [];
  const minYear = Math.min(...allYears);
  const maxYear = Math.max(...allYears, new Date().getFullYear());

  const totals = new Map<string, YearlyInvestmentTotal>();
  for (let year = minYear; year <= maxYear; year++) {
    for (const h of holdings) {
      const value = holdingValueForYear(
        h.snapshots.map((s) => ({ year: s.year, value: Number(s.value) })),
        year,
        h.closedYear,
      );
      if (value === 0) continue;
      const key = `${year}:${h.type}:${h.portfolio.group}`;
      const row = totals.get(key) ?? {
        year,
        type: h.type,
        group: h.portfolio.group,
        total: 0,
      };
      row.total += value;
      totals.set(key, row);
    }
  }
  return [...totals.values()].sort((a, b) => a.year - b.year);
}

/** Total of current investment value across all portfolios for a year. */
export async function getInvestmentTotal(
  year: number,
  householdId: string,
): Promise<number> {
  const summaries = await getPortfolioSummaries(year, householdId);
  return summaries.reduce((s, p) => s + p.value, 0);
}

/** How many of the year's goals are reached, out of the total. */
export async function getGoalStats(
  year: number,
  householdId: string,
): Promise<{ reached: number; total: number }> {
  const goals = await prisma.goal.findMany({
    where: { year, householdId },
    include: { milestones: true },
  });

  let reached = 0;
  let investmentTotal: number | null = null;

  for (const g of goals) {
    if (g.type === "CHECKLIST") {
      if (g.milestones.length > 0 && g.milestones.every((m) => m.done)) reached++;
      continue;
    }
    // NUMERIC — resolve current (manual, linked category, or investment total).
    let current = g.currentAmount ? Number(g.currentAmount) : 0;
    if (g.linkKind === "CATEGORY" && g.linkCategoryId) {
      const agg = await prisma.transaction.aggregate({
        _sum: { amount: true },
        where: { categoryId: g.linkCategoryId, year, householdId },
      });
      current = Number(agg._sum.amount ?? 0);
    } else if (g.linkKind === "INVESTMENT_TOTAL") {
      if (investmentTotal === null)
        investmentTotal = await getInvestmentTotal(year, householdId);
      current = investmentTotal;
    }
    const target = g.targetAmount ? Number(g.targetAmount) : 0;
    if (target > 0 && current >= target) reached++;
  }

  return { reached, total: goals.length };
}
