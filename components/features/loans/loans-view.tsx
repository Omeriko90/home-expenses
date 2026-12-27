"use client";

import { useState, useTransition } from "react";
import { boiRateAt } from "@/lib/loans";
import { Landmark, Plus } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n/context";
import { formatMoney } from "@/lib/utils";
import {
  deleteLoan,
  deleteLoanPause,
  deleteRepaymentEvent,
  setLoanStatus,
  setTransactionsLoan,
} from "@/app/actions/loans";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatCard } from "@/components/shared/stat-card";
import { ChartCard } from "@/components/shared/charts/chart-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoansTimelineChart } from "./loans-timeline-chart";
import { LoanRowItem } from "./loan-row";
import { LoanForm } from "./loan-form";
import { PauseDialog } from "./pause-dialog";
import { RepaymentDialog } from "./repayment-dialog";
import { ArchivedLoans } from "./archived-loans";
import {
  formatMonthKey,
  LoanStatuses,
  type LoanRow,
  type LoanStatusValue,
  type MonthKey,
  type OfferRow,
  type PauseRow,
  type RateChange,
  type RepaymentRow,
} from "./types";
import { OffersSection } from "./offers-section";

function lastPayoffValue(
  activeLoans: LoanRow[],
  noPayoffLabel: string,
): string {
  if (activeLoans.length === 0) return "—";
  if (activeLoans.some((loan) => loan.computed.payoffMonth === null))
    return noPayoffLabel;
  const latest = activeLoans.reduce<MonthKey | null>((latestMonth, loan) => {
    const payoff = loan.computed.payoffMonth as MonthKey;
    if (!latestMonth) return payoff;
    const latestIndex = latestMonth.year * 12 + latestMonth.month;
    return payoff.year * 12 + payoff.month > latestIndex ? payoff : latestMonth;
  }, null);
  return latest ? formatMonthKey(latest.year, latest.month) : "—";
}

export function LoansView({
  loans,
  offers,
  asOf,
  rateHistory,
}: {
  loans: LoanRow[];
  offers: OfferRow[];
  asOf: MonthKey;
  rateHistory: RateChange[];
}) {
  const currentBoiRatePct = boiRateAt(rateHistory, asOf);
  const { t } = useI18n();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LoanRow | null>(null);
  const [pauseTarget, setPauseTarget] = useState<{
    loan: LoanRow;
    pause: PauseRow | null;
  } | null>(null);
  const [repaymentTarget, setRepaymentTarget] = useState<{
    loan: LoanRow;
    event: RepaymentRow | null;
  } | null>(null);
  const [loanToDelete, setLoanToDelete] = useState<LoanRow | null>(null);
  const [pauseToDelete, setPauseToDelete] = useState<PauseRow | null>(null);
  const [repaymentToDelete, setRepaymentToDelete] =
    useState<RepaymentRow | null>(null);
  const [pending, startTransition] = useTransition();

  const activeLoans = loans.filter(
    (loan) => loan.status === LoanStatuses.Active,
  );
  const archivedLoans = loans.filter(
    (loan) => loan.status !== LoanStatuses.Active,
  );
  const monthlyDebt = activeLoans.reduce(
    (sum, loan) => sum + loan.computed.currentMonthlyPayment,
    0,
  );
  const outstanding = activeLoans.reduce(
    (sum, loan) => sum + loan.computed.remainingBalance,
    0,
  );

  function handleDeleteLoan() {
    if (!loanToDelete) return;
    startTransition(async () => {
      await deleteLoan(loanToDelete.id);
      toast.success(t.common.delete);
      setLoanToDelete(null);
    });
  }

  function handleDeletePause() {
    if (!pauseToDelete) return;
    startTransition(async () => {
      await deleteLoanPause(pauseToDelete.id);
      toast.success(t.common.delete);
      setPauseToDelete(null);
    });
  }

  function handleDeleteRepayment() {
    if (!repaymentToDelete) return;
    startTransition(async () => {
      await deleteRepaymentEvent(repaymentToDelete.id);
      toast.success(t.common.delete);
      setRepaymentToDelete(null);
    });
  }

  function handleSetStatus(loan: LoanRow, status: LoanStatusValue) {
    startTransition(async () => {
      await setLoanStatus(loan.id, status);
      toast.success(t.common.save);
    });
  }

  function handleUnlinkTransaction(transactionId: string) {
    startTransition(async () => {
      await setTransactionsLoan([transactionId], null);
      toast.success(t.loans.unlink);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        actions={
          <Button
            className="ms-auto"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus /> {t.loans.add}
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label={t.loans.monthlyDebt}
          value={formatMoney(monthlyDebt)}
          accent="expense"
        />
        <StatCard
          label={t.loans.outstanding}
          value={formatMoney(outstanding)}
          accent="primary"
        />
        <StatCard
          label={t.loans.lastPayoff}
          value={lastPayoffValue(activeLoans, t.loans.noPayoff)}
          accent="income"
        />
      </div>

      {activeLoans.length > 0 && (
        <ChartCard
          title={t.loans.timeline}
          description={t.loans.timelineDesc}
          contentClassName="h-56 sm:h-72"
        >
          <LoansTimelineChart loans={activeLoans} asOf={asOf} />
        </ChartCard>
      )}

      {loans.length === 0 ? (
        <EmptyState icon={<Landmark />} title={t.loans.empty} />
      ) : (
        activeLoans.length > 0 && (
          <Card className="divide-y divide-border overflow-hidden">
            {activeLoans.map((loan) => (
              <LoanRowItem
                key={loan.id}
                loan={loan}
                onEdit={() => {
                  setEditing(loan);
                  setFormOpen(true);
                }}
                onDelete={() => setLoanToDelete(loan)}
                onSetStatus={(status) => handleSetStatus(loan, status)}
                onAddPause={() => setPauseTarget({ loan, pause: null })}
                onEditPause={(pause) => setPauseTarget({ loan, pause })}
                onDeletePause={(pause) => setPauseToDelete(pause)}
                onAddRepayment={() =>
                  setRepaymentTarget({ loan, event: null })
                }
                onEditRepayment={(event) =>
                  setRepaymentTarget({ loan, event })
                }
                onDeleteRepayment={(event) => setRepaymentToDelete(event)}
                onUnlinkTransaction={handleUnlinkTransaction}
              />
            ))}
          </Card>
        )
      )}

      <OffersSection
        offers={offers}
        asOf={asOf}
        rateHistory={rateHistory}
        currentBoiRatePct={currentBoiRatePct}
      />

      {archivedLoans.length > 0 && (
        <ArchivedLoans
          loans={archivedLoans}
          onReopen={(loan) => handleSetStatus(loan, LoanStatuses.Active)}
          onDelete={(loan) => setLoanToDelete(loan)}
        />
      )}

      {formOpen && (
        <LoanForm
          open
          onClose={() => setFormOpen(false)}
          loan={editing}
          currentBoiRatePct={currentBoiRatePct}
        />
      )}
      {pauseTarget && (
        <PauseDialog
          open
          onClose={() => setPauseTarget(null)}
          loan={pauseTarget.loan}
          editing={pauseTarget.pause}
          asOf={asOf}
        />
      )}
      {repaymentTarget && (
        <RepaymentDialog
          open
          onClose={() => setRepaymentTarget(null)}
          loan={repaymentTarget.loan}
          editing={repaymentTarget.event}
          asOf={asOf}
          rateHistory={rateHistory}
        />
      )}
      {loanToDelete && (
        <ConfirmDialog
          open
          onClose={() => setLoanToDelete(null)}
          title={t.loans.deleteConfirm}
          description={loanToDelete.name}
          onConfirm={handleDeleteLoan}
          loading={pending}
        />
      )}
      {pauseToDelete && (
        <ConfirmDialog
          open
          onClose={() => setPauseToDelete(null)}
          title={t.loans.deletePauseConfirm}
          onConfirm={handleDeletePause}
          loading={pending}
        />
      )}
      {repaymentToDelete && (
        <ConfirmDialog
          open
          onClose={() => setRepaymentToDelete(null)}
          title={t.loans.deleteRepaymentConfirm}
          onConfirm={handleDeleteRepayment}
          loading={pending}
        />
      )}
    </div>
  );
}
