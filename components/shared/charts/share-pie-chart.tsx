"use client";

import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { formatMoneyCompact, formatPercent } from "@/lib/utils";
import { colorFor } from "./chart-palette";
import { ChartLegend } from "./chart-legend";
import { ChartTooltip } from "./chart-tooltip";

export type ShareSlice = { name: string; value: number; color?: string | null };

export function SharePieChart({
  data,
  mode = "percent",
}: {
  data: ShareSlice[];
  mode?: "money" | "percent";
}) {
  const total = data.reduce((sum, slice) => sum + slice.value, 0);

  return (
    <div className="flex flex-col gap-2 lg:h-full lg:flex-row lg:items-stretch lg:gap-4">
      <div className="h-64 sm:h-72 lg:h-auto lg:min-h-0 lg:flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 20, bottom: 20, left: 20, right: 20 }}>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="45%"
              outerRadius="80%"
              paddingAngle={2}
              strokeWidth={0}
              label={({ percent, value }) =>
                percent !== undefined && percent >= 0.04
                  ? mode === "money"
                    ? formatMoneyCompact(Number(value))
                    : `${Math.round(percent * 100)}%`
                  : ""
              }
              labelLine={false}
            >
              {data.map((d, i) => (
                <Cell key={d.name} fill={colorFor(d.color, i)} />
              ))}
            </Pie>
            <Tooltip
              content={
                <ChartTooltip
                  formatter={
                    mode === "percent"
                      ? (v) => formatPercent(total > 0 ? v / total : 0)
                      : undefined
                  }
                />
              }
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ChartLegend
        items={data.map((slice) => ({ name: slice.name, color: slice.color }))}
        className="items-center lg:w-36 lg:shrink-0 lg:flex-col lg:flex-nowrap lg:items-start lg:overflow-y-auto"
        itemClassName="lg:min-w-0 lg:shrink-0"
        labelClassName="lg:min-w-0 lg:break-words"
      />
    </div>
  );
}
