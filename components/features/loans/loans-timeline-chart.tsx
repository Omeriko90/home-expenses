"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useI18n } from "@/lib/i18n/context";
import { formatMoneyCompact } from "@/lib/utils";
import { expandLoanImpact } from "@/lib/loans";
import { ChartTooltip } from "@/components/shared/charts/chart-tooltip";
import { useChartDirection } from "@/components/shared/charts/use-chart-direction";
import {
  CHART_COLORS,
  GRID_COLOR,
} from "@/components/shared/charts/chart-palette";
import {
  formatMonthKey,
  TIMELINE_MONTHS,
  type LoanRow,
  type MonthKey,
} from "./types";

function buildMonths(asOf: MonthKey, length: number): MonthKey[] {
  const startIndex = asOf.year * 12 + (asOf.month - 1);
  return Array.from({ length }, (_, offset) => {
    const index = startIndex + offset;
    return { year: Math.floor(index / 12), month: (index % 12) + 1 };
  });
}

export function LoansTimelineChart({
  loans,
  asOf,
}: {
  loans: LoanRow[];
  asOf: MonthKey;
}) {
  const { t } = useI18n();
  const { xAxisReversed, yAxisOrientation } = useChartDirection();

  const allMonths = buildMonths(asOf, TIMELINE_MONTHS);
  const impacts = loans.map((loan) =>
    expandLoanImpact(loan.computed.schedule, allMonths),
  );
  const lastPaidIndex = allMonths.reduce(
    (lastIndex, _, monthIndex) =>
      impacts.some((impact) => impact[monthIndex] > 0) ? monthIndex : lastIndex,
    0,
  );
  const months = allMonths.slice(0, lastPaidIndex + 1);
  const data = months.map((month, monthIndex) => ({
    month: formatMonthKey(month.year, month.month),
    ...Object.fromEntries(
      loans.map((loan, loanIndex) => [
        loan.id,
        impacts[loanIndex][monthIndex],
      ]),
    ),
  }));

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, left: 4, right: 4 }}>
        <CartesianGrid
          strokeDasharray="3 3"
          stroke={GRID_COLOR}
          vertical={false}
        />
        <XAxis
          dataKey="month"
          reversed={xAxisReversed}
          interval="preserveStartEnd"
          tick={{ fontSize: 10 }}
          tickMargin={4}
          tickLine={false}
        />
        <YAxis
          orientation={yAxisOrientation}
          tickFormatter={formatMoneyCompact}
          tick={{ fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          width={56}
        />
        <Tooltip
          content={<ChartTooltip totalLabel={t.common.total} />}
          shared
          cursor={{ fill: GRID_COLOR, opacity: 0.4 }}
        />
        <Legend
          iconType="circle"
          iconSize={8}
          formatter={(value: string) => (
            <span className="text-xs text-foreground">{value}</span>
          )}
        />
        {loans.map((loan, loanIndex) => (
          <Bar
            key={loan.id}
            dataKey={loan.id}
            name={loan.name}
            stackId="payments"
            fill={CHART_COLORS[loanIndex % CHART_COLORS.length]}
            radius={
              loanIndex === loans.length - 1 ? [3, 3, 0, 0] : undefined
            }
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
