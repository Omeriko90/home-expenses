"use client";

import { useMemo } from "react";
import type { ForecastData, MonthKey } from "./types";

export type PlannedTotals = {
  planned: number[];
  totalPlanned: number;
  loansTotal: number[];
  worstMonth: MonthKey;
  worstMonthSpend: number;
};

export function usePlannedTotals(
  forecast: ForecastData,
  excludedIds: Set<string>,
): PlannedTotals {
  const { months, baselineTotal, income, items, loans } = forecast;
  return useMemo(() => {
    const planned = months.map((_, monthIndex) =>
      items.reduce(
        (sum, item) =>
          excludedIds.has(item.id) ? sum : sum + item.impact[monthIndex],
        0,
      ),
    );
    const loansTotal = months.map((_, monthIndex) =>
      loans.reduce((sum, loan) => sum + loan.impact[monthIndex], 0),
    );
    const net = (monthIndex: number) =>
      income[monthIndex] -
      baselineTotal[monthIndex] -
      loansTotal[monthIndex] -
      planned[monthIndex];
    const worstIndex = planned.reduce(
      (worst, _, monthIndex) => (net(monthIndex) < net(worst) ? monthIndex : worst),
      0,
    );
    return {
      planned,
      totalPlanned: planned.reduce((sum, amount) => sum + amount, 0),
      loansTotal,
      worstMonth: months[worstIndex],
      worstMonthSpend:
        baselineTotal[worstIndex] + loansTotal[worstIndex] + planned[worstIndex],
    };
  }, [months, baselineTotal, income, items, loans, excludedIds]);
}
