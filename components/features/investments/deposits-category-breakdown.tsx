"use client";

import { useI18n } from "@/lib/i18n/context";
import { formatMoney, formatPercentCompact } from "@/lib/utils";
import { colorFor } from "@/components/shared/charts/chart-palette";
import { ChartLegend } from "@/components/shared/charts/chart-legend";
import { Card, CardContent } from "@/components/ui/card";
import type { DepositCategory } from "./deposits-summary";

export function DepositsCategoryBreakdown({
  categories,
  total,
}: {
  categories: DepositCategory[];
  total: number;
}) {
  const { t } = useI18n();

  return (
    <Card>
      <CardContent className="flex flex-col gap-3 py-4">
        <h3 className="text-sm font-medium text-muted-foreground">
          {t.investments.depositsByCategory}
        </h3>
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-muted">
          {categories.map((category, index) => (
            <div
              key={category.name}
              className="h-full"
              style={{
                width: `${(category.total / total) * 100}%`,
                backgroundColor: colorFor(null, index),
              }}
            />
          ))}
        </div>
        <ChartLegend
          items={categories.map((category) => ({
            name: category.name,
            value: `${formatMoney(category.total)} ${formatPercentCompact(category.total / total)}`,
          }))}
        />
      </CardContent>
    </Card>
  );
}
