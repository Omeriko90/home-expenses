"use client";

import { useI18n } from "@/lib/i18n/context";
import { formatMoney } from "@/lib/utils";
import { EditDeleteActions } from "@/components/shared/edit-delete-actions";
import { TotalsFooterRow } from "@/components/shared/totals-footer-row";
import { Card, CardContent } from "@/components/ui/card";
import { Table, type TableColumn } from "@/components/ui/table/Table";
import type { TxRow } from "@/components/features/transactions/transaction-form";
import { DepositsCategoryBreakdown } from "./deposits-category-breakdown";
import { groupDepositsByCategory } from "./deposits-summary";

export function PortfolioDeposits({
  deposits,
  onEdit,
  onDelete,
}: {
  deposits: TxRow[];
  onEdit: (deposit: TxRow) => void;
  onDelete: (deposit: TxRow) => void;
}) {
  const { t } = useI18n();

  if (deposits.length === 0) {
    return (
      <Card>
        <CardContent className="py-8">
          <p className="text-center text-sm text-muted-foreground">
            {t.investments.noDeposits}
          </p>
        </CardContent>
      </Card>
    );
  }

  const { categories: depositCategories, total } =
    groupDepositsByCategory(deposits);

  const columns: TableColumn<TxRow>[] = [
    {
      header: t.transactions.date,
      headClassName: "w-28",
      cellClassName: "text-muted-foreground",
      cell: (deposit) => {
        const date = new Date(deposit.date);
        return `${t.months[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
      },
    },
    {
      header: t.investments.depositSource,
      cellClassName: "font-medium",
      cell: (deposit) => deposit.businessName,
    },
    { header: t.common.category, cell: (deposit) => deposit.categoryName },
    {
      header: t.common.amount,
      headClassName: "w-32 text-end",
      cellClassName: "text-end tnum font-medium",
      cell: (deposit) => formatMoney(deposit.amount, { decimals: true }),
    },
    {
      headClassName: "w-20",
      cell: (deposit) => (
        <EditDeleteActions
          onEdit={() => onEdit(deposit)}
          onDelete={() => onDelete(deposit)}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      {depositCategories.length > 1 && total > 0 && (
        <DepositsCategoryBreakdown categories={depositCategories} total={total} />
      )}
      <Card className="overflow-hidden">
        <Table
          columns={columns}
          data={deposits}
          rowKey={(deposit) => deposit.id}
        />
        <TotalsFooterRow>
          <span className="text-muted-foreground">
            {deposits.length} {t.investments.deposits}
          </span>
          <span className="tnum">{formatMoney(total, { decimals: true })}</span>
        </TotalsFooterRow>
      </Card>
    </div>
  );
}
