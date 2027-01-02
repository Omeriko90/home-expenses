"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n/context";
import type { PortfolioSummary } from "@/lib/summary";
import {
  deleteHolding,
  createDeposit,
  updateDeposit,
  deleteDeposit,
  reopenHolding,
} from "@/app/actions/investments";
import type { AutocompleteOption } from "@/components/shared/autocomplete";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs } from "@/components/ui/tabs/Tabs";
import {
  TransactionForm,
  type TxRow,
  type TxCategory,
} from "@/components/features/transactions/transaction-form";
import { HoldingForm, type Holding } from "./holding-form";
import { HoldingsAccordion } from "./holdings-accordion";
import { PortfolioDeposits } from "./portfolio-deposits";
import { CloseHoldingDialog } from "./close-holding-dialog";

const PortfolioTab = {
  Holdings: "holdings",
  Deposits: "deposits",
} as const;
type PortfolioTab = (typeof PortfolioTab)[keyof typeof PortfolioTab];

export function PortfolioSection({
  portfolio,
  year,
  years,
  typeFilter,
  typeOptions,
  investmentCategories,
  deposits,
}: {
  portfolio: PortfolioSummary;
  year: number;
  years: number[];
  typeFilter: string | null;
  typeOptions: AutocompleteOption[];
  investmentCategories: TxCategory[];
  deposits: TxRow[];
}) {
  const { t } = useI18n();

  const [holdingForm, setHoldingForm] = useState<{
    open: boolean;
    editing: Holding | null;
  }>({ open: false, editing: null });
  const [toDelete, setToDelete] = useState<Holding | null>(null);
  const [toClose, setToClose] = useState<Holding | null>(null);
  const [depositForm, setDepositForm] = useState<{
    open: boolean;
    editing: TxRow | null;
  }>({ open: false, editing: null });
  const [depositToDelete, setDepositToDelete] = useState<TxRow | null>(null);
  const [tab, setTab] = useState<PortfolioTab>(PortfolioTab.Holdings);
  const [pending, startTransition] = useTransition();

  const currentMonth = new Date().getUTCMonth() + 1;
  const holdings = typeFilter
    ? portfolio.holdings.filter((holding) => holding.type === typeFilter)
    : portfolio.holdings;

  function handleDelete() {
    if (!toDelete) return;
    startTransition(async () => {
      await deleteHolding(toDelete.id);
      toast.success(t.common.delete);
      setToDelete(null);
    });
  }

  function handleDeleteDeposit() {
    if (!depositToDelete) return;
    startTransition(async () => {
      await deleteDeposit(depositToDelete.id);
      toast.success(t.common.delete);
      setDepositToDelete(null);
    });
  }

  function handleReopen(holding: Holding) {
    startTransition(async () => {
      await reopenHolding(holding.id);
      toast.success(t.common.save);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{portfolio.name}</h2>

      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as PortfolioTab)}
        actions={
          tab === PortfolioTab.Holdings ? (
            <Button
              size="sm"
              onClick={() => setHoldingForm({ open: true, editing: null })}
            >
              <Plus /> {t.investments.addHolding}
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={() => setDepositForm({ open: true, editing: null })}
            >
              <Plus /> {t.investments.addDeposit}
            </Button>
          )
        }
        items={[
          {
            value: PortfolioTab.Holdings,
            label: t.investments.holdings,
            contentClassName: "mt-3",
            content:
              holdings.length === 0 ? (
                <Card>
                  <CardContent className="py-8">
                    <p className="text-center text-sm text-muted-foreground">
                      {t.investments.empty}
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <HoldingsAccordion
                  holdings={holdings}
                  onEdit={(holding) =>
                    setHoldingForm({ open: true, editing: holding })
                  }
                  onDelete={setToDelete}
                  onClose={setToClose}
                  onReopen={handleReopen}
                />
              ),
          },
          {
            value: PortfolioTab.Deposits,
            label: t.investments.deposits,
            contentClassName: "mt-3",
            content: (
              <PortfolioDeposits
                deposits={deposits}
                onEdit={(deposit) =>
                  setDepositForm({ open: true, editing: deposit })
                }
                onDelete={setDepositToDelete}
              />
            ),
          },
        ]}
      />

      {holdingForm.open && (
        <HoldingForm
          open
          onClose={() => setHoldingForm((prev) => ({ ...prev, open: false }))}
          editing={holdingForm.editing}
          portfolioId={portfolio.id}
          year={year}
          typeOptions={typeOptions}
        />
      )}
      {depositForm.open && (
        <TransactionForm
          open
          mode="deposit"
          title={
            depositForm.editing
              ? t.investments.editDeposit
              : t.investments.addDeposit
          }
          onSubmit={(input, editingId) =>
            editingId
              ? updateDeposit(editingId, input)
              : createDeposit(portfolio.id, input)
          }
          onClose={() => setDepositForm((prev) => ({ ...prev, open: false }))}
          editing={depositForm.editing}
          categories={investmentCategories}
          year={year}
          month={depositForm.editing?.month ?? currentMonth}
        />
      )}
      {toDelete && (
        <ConfirmDialog
          open
          onClose={() => setToDelete(null)}
          title={t.investments.deleteConfirm}
          description={toDelete.instrument}
          onConfirm={handleDelete}
          loading={pending}
        />
      )}
      {depositToDelete && (
        <ConfirmDialog
          open
          onClose={() => setDepositToDelete(null)}
          title={t.investments.deleteDepositConfirm}
          description={depositToDelete.businessName}
          onConfirm={handleDeleteDeposit}
          loading={pending}
        />
      )}
      {toClose && (
        <CloseHoldingDialog
          open
          onClose={() => setToClose(null)}
          holding={toClose}
          year={year}
          years={years}
        />
      )}
    </div>
  );
}
