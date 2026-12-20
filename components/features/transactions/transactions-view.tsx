"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n/context";
import { formatMoney, cn } from "@/lib/utils";
import type { BulkTransactionPatch } from "@/lib/schemas/transactions";
import {
  createTransaction,
  updateTransaction,
  deleteTransaction,
  deleteTransactions,
  updateTransactions,
} from "@/app/actions/transactions";
import { EmptyState } from "@/components/shared/empty-state";
import { MonthYearPicker } from "@/components/shared/month-year-picker";
import { ImportDialog } from "@/components/features/import/import-dialog";
import { EditDeleteActions } from "@/components/shared/edit-delete-actions";
import { BulkActionBar } from "@/components/shared/bulk-action-bar";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { TotalsFooterRow } from "@/components/shared/totals-footer-row";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DropdownMenu } from "@/components/ui/dropdown-menu/DropdownMenu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Table, type TableColumn } from "@/components/ui/table/Table";
import {
  TransactionForm,
  type TxRow,
  type TxCategory,
  type TxLoanOption,
} from "./transaction-form";
import { BulkEditDialog } from "./bulk-edit-dialog";
import { TransactionFilters, type TxKind } from "./transaction-filters";

export function TransactionsView({
  year,
  month,
  debitDay,
  categories,
  rows,
  loans = [],
}: {
  year: number;
  month: number;
  debitDay: number;
  categories: TxCategory[];
  rows: TxRow[];
  loans?: TxLoanOption[];
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [categoryIds, setCategoryIds] = React.useState<string[]>([]);
  const [kind, setKind] = React.useState<TxKind>("all");
  const [amountMin, setAmountMin] = React.useState<number | "">("");
  const [amountMax, setAmountMax] = React.useState<number | "">("");
  const [q, setQ] = React.useState("");
  const [importOpen, setImportOpen] = React.useState(false);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<TxRow | null>(null);
  const [toDelete, setToDelete] = React.useState<TxRow | null>(null);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [bulkConfirmOpen, setBulkConfirmOpen] = React.useState(false);
  const [bulkEditOpen, setBulkEditOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  const deferredQ = React.useDeferredValue(q);
  const deferredMin = React.useDeferredValue(amountMin);
  const deferredMax = React.useDeferredValue(amountMax);
  const { filtered, total } = React.useMemo(() => {
    const needle = deferredQ.toLowerCase();
    const filtered = rows.filter((r) => {
      if (categoryIds.length > 0 && !categoryIds.includes(r.categoryId)) return false;
      if (kind !== "all" && r.kind !== kind) return false;
      if (deferredMin !== "" && r.amount < deferredMin) return false;
      if (deferredMax !== "" && r.amount > deferredMax) return false;
      if (needle && !r.businessName.toLowerCase().includes(needle)) return false;
      return true;
    });
    const total = filtered.reduce((s, r) => s + r.amount, 0);
    return { filtered, total };
  }, [rows, categoryIds, kind, deferredMin, deferredMax, deferredQ]);

  const activeFilters =
    Number(categoryIds.length > 0) +
    Number(kind !== "all") +
    Number(amountMin !== "") +
    Number(amountMax !== "");

  const filterProps = {
    categories,
    categoryIds,
    onCategoryIdsChange: setCategoryIds,
    kind,
    onKindChange: setKind,
    amountMin,
    onAmountMinChange: setAmountMin,
    amountMax,
    onAmountMaxChange: setAmountMax,
  };

  function clearFilters() {
    setCategoryIds([]);
    setKind("all");
    setAmountMin("");
    setAmountMax("");
  }
  function openAdd() {
    setEditing(null);
    setFormOpen(true);
  }
  function openEdit(r: TxRow) {
    setEditing(r);
    setFormOpen(true);
  }
  function handleDelete() {
    if (!toDelete) return;
    startTransition(async () => {
      await deleteTransaction(toDelete.id);
      toast.success(t.common.delete);
      setToDelete(null);
    });
  }

  const selectedRows = filtered.filter((r) => selected.has(r.id));

  function toggleRow(id: string, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }
  function toggleAll(checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const r of filtered) {
        if (checked) next.add(r.id);
        else next.delete(r.id);
      }
      return next;
    });
  }
  function handleBulkDelete() {
    startTransition(async () => {
      const res = await deleteTransactions(selectedRows.map((r) => r.id));
      toast.success(
        t.common.selectedCount.replace("{n}", String(res.count)),
      );
      setSelected(new Set());
      setBulkConfirmOpen(false);
    });
  }
  function handleBulkEdit(patch: BulkTransactionPatch) {
    startTransition(async () => {
      const res = await updateTransactions(
        selectedRows.map((row) => row.id),
        patch,
      );
      toast.success(
        t.transactions.bulkEditApplied.replace("{n}", String(res.count)),
      );
      if (
        res.movedTo &&
        (res.movedTo.year !== year || res.movedTo.month !== month)
      ) {
        toast.info(
          t.transactions.bulkMovedTo
            .replace("{month}", t.months[res.movedTo.month - 1])
            .replace("{year}", String(res.movedTo.year)),
        );
      }
      setSelected(new Set());
      setBulkEditOpen(false);
      router.refresh();
    });
  }

  const allSelected =
    filtered.length > 0 && filtered.every((r) => selected.has(r.id));
  const headerChecked = allSelected
    ? true
    : selectedRows.length > 0
      ? "indeterminate"
      : false;

  const columns: TableColumn<TxRow>[] = [
    {
      headClassName: "w-10",
      header: (
        <Checkbox
          checked={headerChecked}
          onCheckedChange={(v) => toggleAll(v === true)}
          aria-label={t.common.all}
        />
      ),
      cell: (r) => (
        <Checkbox
          checked={selected.has(r.id)}
          onCheckedChange={(v) => toggleRow(r.id, v === true)}
          aria-label={r.businessName}
        />
      ),
    },
    {
      header: t.transactions.date,
      headClassName: "w-28",
      cellClassName: "tnum text-muted-foreground",
      cell: (r) => formatDate(r.date),
    },
    {
      header: t.transactions.business,
      cellClassName: "font-medium",
      cell: (r) => (
        <span className="inline-flex items-center gap-2">
          {r.businessName}
          {r.loanName && <Badge variant="primary">{r.loanName}</Badge>}
        </span>
      ),
    },
    { header: t.common.category, cell: (r) => r.categoryName },
    {
      header: t.transactions.kind,
      headClassName: "w-24",
      cell: (r) => (
        <Badge variant={r.kind === "FIXED" ? "primary" : "default"}>
          {r.kind === "FIXED" ? t.transactions.fixed : t.transactions.variable}
        </Badge>
      ),
    },
    {
      header: t.common.amount,
      headClassName: "w-32 text-end",
      cellClassName: (r) =>
        cn("text-end tnum font-medium", r.amount < 0 && "text-success"),
      cell: (r) => formatMoney(r.amount, { decimals: true }),
    },
    {
      headClassName: "w-20",
      cell: (r) => (
        <EditDeleteActions
          onEdit={() => openEdit(r)}
          onDelete={() => setToDelete(r)}
        />
      ),
    },
  ];

  return (
    <div className="flex h-[calc(100dvh-7rem-1px)] min-h-0 flex-col gap-3 sm:gap-6">
      <div className="flex items-center justify-between gap-2">
        <MonthYearPicker year={year} month={month} debitDay={debitDay} />
        <div className="hidden items-center gap-2 sm:flex">
          <Button
            variant="outline"
            onClick={() => setImportOpen(true)}
            className="bg-surface"
          >
            <Upload /> {t.nav.import}
          </Button>
          <Button onClick={openAdd}>
            <Plus /> {t.transactions.add}
          </Button>
        </div>
        <div className="flex items-center gap-2 sm:hidden">
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className="bg-surface"
                aria-label={t.common.filters}
              >
                <SlidersHorizontal />
                {activeFilters > 0 && (
                  <Badge variant="primary">{activeFilters}</Badge>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="flex flex-col gap-3 p-4">
              <TransactionFilters layout="xs" {...filterProps} />
              {activeFilters > 0 && (
                <Button variant="ghost" onClick={clearFilters}>
                  {t.common.clearFilters}
                </Button>
              )}
            </PopoverContent>
          </Popover>
          <DropdownMenu
            align="end"
            trigger={
              <Button
                variant="outline"
                size="icon"
                className="bg-surface"
                aria-label={t.common.more}
              >
                <MoreHorizontal />
              </Button>
            }
            items={[
              {
                label: t.transactions.add,
                icon: <Plus className="size-4" />,
                onSelect: openAdd,
              },
              {
                label: t.nav.import,
                icon: <Upload className="size-4" />,
                onSelect: () => setImportOpen(true),
              },
            ]}
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="relative sm:max-w-xs">
          <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t.common.search}
            className="ps-9"
          />
        </div>
        <div className="hidden flex-wrap items-center gap-3 sm:flex">
          <TransactionFilters layout="sm" {...filterProps} />
          {activeFilters > 0 && (
            <Button variant="ghost" onClick={clearFilters}>
              {t.common.clearFilters}
            </Button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={t.transactions.empty}
          action={
            <Button onClick={openAdd} variant="outline" className="bg-surface">
              <Plus /> {t.transactions.add}
            </Button>
          }
        />
      ) : (
        <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <Table
            columns={columns}
            data={filtered}
            rowKey={(r) => r.id}
            containerClassName="min-h-0 flex-1 overflow-y-auto"
            headerClassName="shadow-divider"
          />
          <TotalsFooterRow>
            <span>
              {filtered.length} {t.transactions.count}
            </span>
            <span className="tnum">
              {t.common.total}: {formatMoney(total, { decimals: true })}
            </span>
          </TotalsFooterRow>
        </Card>
      )}

      <BulkActionBar
        count={selectedRows.length}
        onClear={() => setSelected(new Set())}
      >
        <Button
          variant="outline"
          size="sm"
          onClick={() => setBulkEditOpen(true)}
        >
          <Pencil /> {t.common.edit}
        </Button>
        <Button
          variant="danger"
          size="sm"
          onClick={() => setBulkConfirmOpen(true)}
        >
          <Trash2 /> {t.common.delete}
        </Button>
      </BulkActionBar>

      {importOpen && <ImportDialog open onClose={() => setImportOpen(false)} />}

      {formOpen && (
        <TransactionForm
          open
          title={editing ? t.transactions.edit : t.transactions.add}
          onSubmit={async (input, editingId) => {
            const res = editingId
              ? await updateTransaction(editingId, input)
              : await createTransaction(input);
            if (
              res.movedTo &&
              (res.movedTo.year !== year || res.movedTo.month !== month)
            ) {
              toast.info(
                t.transactions.movedTo
                  .replace("{month}", t.months[res.movedTo.month - 1])
                  .replace("{year}", String(res.movedTo.year)),
              );
            }
            return res;
          }}
          onClose={() => setFormOpen(false)}
          editing={editing}
          categories={categories}
          loans={loans}
          year={year}
          month={month}
          debitDay={debitDay}
        />
      )}

      {toDelete && (
        <ConfirmDialog
          open
          onClose={() => setToDelete(null)}
          title={t.transactions.deleteConfirm}
          description={toDelete.businessName}
          onConfirm={handleDelete}
          loading={pending}
        />
      )}

      {bulkConfirmOpen && (
        <ConfirmDialog
          open
          onClose={() => setBulkConfirmOpen(false)}
          title={t.transactions.bulkDeleteConfirm}
          description={t.common.selectedCount.replace(
            "{n}",
            String(selectedRows.length),
          )}
          onConfirm={handleBulkDelete}
          loading={pending}
        />
      )}

      {bulkEditOpen && (
        <BulkEditDialog
          open
          onClose={() => setBulkEditOpen(false)}
          count={selectedRows.length}
          categories={categories}
          loans={loans}
          onSubmit={handleBulkEdit}
          pending={pending}
        />
      )}
    </div>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}
