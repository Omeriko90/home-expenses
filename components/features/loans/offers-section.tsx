"use client";

import { useMemo, useState, useTransition } from "react";
import { ArrowLeftRight, ChevronDown, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n/context";
import { cn, formatMoney } from "@/lib/utils";
import { computeOffer } from "@/lib/loans";
import { deleteLoanOffer } from "@/app/actions/loans";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, type TableColumn } from "@/components/ui/table/Table";
import { IconButton } from "@/components/shared/icon-button";
import { RowActions } from "@/components/shared/row-actions";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { OfferForm } from "./offer-form";
import { LoanForm } from "./loan-form";
import { formatLoanRate } from "./loan-row";
import {
  formatMonthKey,
  type MonthKey,
  type OfferRow,
  type RateChange,
} from "./types";

type ComputedOffer = OfferRow & {
  computed: ReturnType<typeof computeOffer>;
};

export function OffersSection({
  offers,
  asOf,
  rateHistory,
  currentBoiRatePct,
}: {
  offers: OfferRow[];
  asOf: MonthKey;
  rateHistory: RateChange[];
  currentBoiRatePct: number | null;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(offers.length > 0);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<OfferRow | null>(null);
  const [offerToDelete, setOfferToDelete] = useState<OfferRow | null>(null);
  const [converting, setConverting] = useState<OfferRow | null>(null);
  const [converted, setConverted] = useState<OfferRow | null>(null);
  const [pending, startTransition] = useTransition();

  const rows: ComputedOffer[] = useMemo(
    () =>
      offers.map((offer) => ({
        ...offer,
        computed: computeOffer(offer, asOf, rateHistory),
      })),
    [offers, asOf, rateHistory],
  );
  const cheapestId =
    rows.length > 1
      ? rows.reduce((best, row) =>
          row.computed.totalPaid < best.computed.totalPaid ? row : best,
        ).id
      : null;

  function handleDeleteOffer(offer: OfferRow, onDone: () => void) {
    startTransition(async () => {
      await deleteLoanOffer(offer.id);
      toast.success(t.common.delete);
      onDone();
    });
  }

  const columns: TableColumn<ComputedOffer>[] = [
    {
      header: t.common.name,
      cell: (row) => (
        <div className="flex flex-col">
          <span className="flex items-center gap-2 font-medium">
            {row.name}
            {row.id === cheapestId && (
              <Badge variant="success">{t.loans.offers.cheapest}</Badge>
            )}
          </span>
          {row.lender && (
            <span className="text-xs text-muted-foreground">{row.lender}</span>
          )}
        </div>
      ),
    },
    {
      header: t.loans.annualRate,
      cell: (row) =>
        formatLoanRate(row, row.computed.effectiveRatePct, t.loans.prime),
    },
    {
      header: t.loans.principal,
      cell: (row) => formatMoney(row.principal),
    },
    {
      header: t.loans.termMonths,
      cell: (row) => row.termMonths,
    },
    {
      header: t.loans.monthlyPayment,
      cell: (row) => formatMoney(row.computed.monthlyPayment, { decimals: true }),
    },
    {
      header: t.loans.totalInterest,
      cell: (row) => formatMoney(row.computed.totalInterest),
    },
    {
      header: t.loans.offers.totalPaid,
      cell: (row) => formatMoney(row.computed.totalPaid),
    },
    {
      header: t.loans.payoff,
      cell: (row) =>
        row.computed.payoffMonth
          ? formatMonthKey(
              row.computed.payoffMonth.year,
              row.computed.payoffMonth.month,
            )
          : "—",
    },
    {
      cell: (row) => (
        <RowActions className="justify-end">
          <IconButton
            label={t.loans.offers.convert}
            onClick={() => setConverting(row)}
          >
            <ArrowLeftRight />
          </IconButton>
          <IconButton
            label={t.common.edit}
            onClick={() => {
              setEditing(row);
              setFormOpen(true);
            }}
          >
            <Pencil />
          </IconButton>
          <IconButton
            label={t.common.delete}
            onClick={() => setOfferToDelete(row)}
          >
            <Trash2 />
          </IconButton>
        </RowActions>
      ),
    },
  ];

  return (
    <Card className="overflow-hidden">
      <Button
        variant="ghost"
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        className="h-auto w-full justify-between rounded-none px-5 py-5 text-base font-medium text-muted-foreground hover:text-foreground"
      >
        <span>
          {t.loans.offers.title} ({offers.length})
        </span>
        <ChevronDown
          className={cn("size-5 transition-transform", open && "rotate-180")}
        />
      </Button>
      {open && (
        <div className="flex flex-col gap-3 border-t border-border p-4">
          {offers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t.loans.offers.empty}
            </p>
          ) : (
            <Table
              columns={columns}
              data={rows}
              rowKey={(row) => row.id}
              rowClassName="group/row"
            />
          )}
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus /> {t.loans.offers.add}
          </Button>
        </div>
      )}

      {formOpen && (
        <OfferForm
          open
          onClose={() => setFormOpen(false)}
          offer={editing}
          currentBoiRatePct={currentBoiRatePct}
        />
      )}
      {converting && (
        <LoanForm
          open
          onClose={() => setConverting(null)}
          currentBoiRatePct={currentBoiRatePct}
          prefill={converting}
          onCreated={() => setConverted(converting)}
        />
      )}
      {offerToDelete && (
        <ConfirmDialog
          open
          onClose={() => setOfferToDelete(null)}
          title={t.loans.offers.deleteConfirm}
          description={offerToDelete.name}
          onConfirm={() =>
            handleDeleteOffer(offerToDelete, () => setOfferToDelete(null))
          }
          loading={pending}
        />
      )}
      {converted && (
        <ConfirmDialog
          open
          onClose={() => setConverted(null)}
          title={t.loans.offers.deleteAfterConvert}
          description={converted.name}
          onConfirm={() => handleDeleteOffer(converted, () => setConverted(null))}
          loading={pending}
        />
      )}
    </Card>
  );
}
