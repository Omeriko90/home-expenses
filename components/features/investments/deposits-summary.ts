import type { TxRow } from "@/components/features/transactions/transaction-form";

export type DepositCategory = { name: string; total: number };

export function groupDepositsByCategory(deposits: TxRow[]): {
  categories: DepositCategory[];
  total: number;
} {
  const byCategory = new Map<string, DepositCategory>();
  for (const deposit of deposits) {
    const existing = byCategory.get(deposit.categoryId);
    if (existing) {
      existing.total += deposit.amount;
    } else {
      byCategory.set(deposit.categoryId, {
        name: deposit.categoryName,
        total: deposit.amount,
      });
    }
  }

  const categories = [...byCategory.values()].sort(
    (first, second) => second.total - first.total,
  );
  const total = categories.reduce((sum, category) => sum + category.total, 0);

  return { categories, total };
}
