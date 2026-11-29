"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/context";
import { Button } from "@/components/ui/button";
import { colorFor } from "./chart-palette";

export const MAX_LEGEND_ITEMS = 8;

export type ChartLegendItem = {
  name: string;
  color?: string | null;
  value?: ReactNode;
};

export function ChartLegend({
  items,
  collapseAfter = MAX_LEGEND_ITEMS,
  className,
  itemClassName,
  labelClassName,
}: {
  items: ChartLegendItem[];
  collapseAfter?: number;
  className?: string;
  itemClassName?: string;
  labelClassName?: string;
}) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);

  const collapsible = items.length > collapseAfter;
  const shown = expanded ? items : items.slice(0, collapseAfter);

  return (
    <ul className={cn("flex flex-wrap gap-x-3 gap-y-1.5", className)}>
      {shown.map((item, index) => (
        <li
          key={item.name}
          className={cn("flex items-center gap-1.5 text-xs", itemClassName)}
        >
          <span
            className="inline-block size-2 shrink-0 rounded-full"
            style={{ backgroundColor: colorFor(item.color, index) }}
          />
          <span dir="auto" className={labelClassName}>
            {item.name}
          </span>
          {item.value != null && (
            <span className="tnum text-muted-foreground">{item.value}</span>
          )}
        </li>
      ))}
      {collapsible && (
        <li>
          <Button
            variant="link"
            onClick={() => setExpanded((value) => !value)}
            className="h-auto p-0 text-xs"
          >
            {expanded
              ? t.common.showLess
              : t.common.showAll.replace("{n}", String(items.length))}
          </Button>
        </li>
      )}
    </ul>
  );
}
