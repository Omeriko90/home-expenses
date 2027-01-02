import type { PortfolioSummary } from "@/lib/summary";

type Holding = PortfolioSummary["holdings"][number];

export type HoldingTypeGroup = {
  type: string;
  items: Holding[];
  sum: number;
};

export function groupHoldingsByType(holdings: Holding[]): HoldingTypeGroup[] {
  const byType = new Map<string, Holding[]>();
  for (const h of holdings) {
    const key = h.type || "";
    byType.set(key, [...(byType.get(key) ?? []), h]);
  }
  return [...byType.entries()]
    .map(([type, items]) => ({
      type,
      items,
      sum: items.reduce((acc, h) => acc + h.value, 0),
    }))
    .sort((a, b) => {
      if (!a.type) return 1;
      if (!b.type) return -1;
      return b.sum - a.sum;
    });
}

export type SnapshotLike = { year: number; value: number };

export function holdingValueForYear(
  snapshots: SnapshotLike[],
  year: number,
  closedYear: number | null,
): number {
  if (closedYear !== null && year >= closedYear) return 0;
  let best: SnapshotLike | null = null;
  for (const s of snapshots) {
    if (s.year > year) continue;
    if (!best || s.year > best.year) best = s;
  }
  return best ? best.value : 0;
}
