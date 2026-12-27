"use client";

import { useState } from "react";
import {
  Ban,
  Check,
  ChevronDown,
  CirclePause,
  HandCoins,
  Link2Off,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import { cn, formatMoney } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu } from "@/components/ui/dropdown-menu/DropdownMenu";
import { IconButton } from "@/components/shared/icon-button";
import { ProgressBar } from "@/components/shared/progress-bar";
import { LoanSubItem } from "./loan-sub-item";
import {
  formatMonthKey,
  LoanRateTypes,
  LoanStatuses,
  LoanTypes,
  RepaymentStrategies,
  type DerivedLoanStatus,
  type LoanRow,
  type LoanStatusValue,
  type PauseRow,
  type RepaymentRow,
} from "./types";

export function formatLoanRate(
  loan: Pick<LoanRow, "rateType" | "spreadPct" | "annualRatePct">,
  effectiveRatePct: number | null,
  primeLabel: string,
): string | null {
  if (loan.rateType === LoanRateTypes.Prime) {
    const spread = loan.spreadPct ?? 0;
    const spreadPart =
      spread === 0
        ? ""
        : ` ${spread > 0 ? "+" : "−"} ${Math.abs(spread).toFixed(2)}%`;
    const effectivePart =
      effectiveRatePct !== null ? ` (${effectiveRatePct.toFixed(2)}%)` : "";
    return `${primeLabel}${spreadPart}${effectivePart}`;
  }
  return loan.annualRatePct !== null ? `${loan.annualRatePct}%` : null;
}

const STATUS_VARIANTS: Record<
  DerivedLoanStatus,
  "success" | "warning" | "primary" | "default"
> = {
  active: "success",
  paused: "warning",
  paidOff: "primary",
  closed: "default",
};

function formatTransactionDate(iso: string): string {
  const date = new Date(iso);
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getUTCFullYear()}`;
}

type LoanRowItemProps = {
  loan: LoanRow;
  onEdit: () => void;
  onDelete: () => void;
  onSetStatus: (status: LoanStatusValue) => void;
  onAddPause: () => void;
  onEditPause: (pause: PauseRow) => void;
  onDeletePause: (pause: PauseRow) => void;
  onAddRepayment: () => void;
  onEditRepayment: (event: RepaymentRow) => void;
  onDeleteRepayment: (event: RepaymentRow) => void;
  onUnlinkTransaction: (transactionId: string) => void;
};

export function LoanRowItem({
  loan,
  onEdit,
  onDelete,
  onSetStatus,
  onAddPause,
  onEditPause,
  onDeletePause,
  onAddRepayment,
  onEditRepayment,
  onDeleteRepayment,
  onUnlinkTransaction,
}: LoanRowItemProps) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);

  const { computed } = loan;
  const typeLabel =
    loan.type === LoanTypes.Fixed ? t.loans.typeFixed : t.loans.typeAmortized;
  const statusLabel = {
    active: t.loans.statusActive,
    paused: t.loans.statusPaused,
    paidOff: t.loans.statusPaidOff,
    closed: t.loans.statusClosed,
  }[computed.derivedStatus];
  const paymentsLeft =
    loan.type === LoanTypes.Fixed &&
    computed.currentMonthlyPayment > 0 &&
    computed.remainingBalance > 0
      ? Math.ceil(computed.remainingBalance / computed.currentMonthlyPayment)
      : null;
  const rateLabel =
    loan.type === LoanTypes.Amortized
      ? formatLoanRate(loan, computed.currentAnnualRatePct, t.loans.prime)
      : null;
  const metaParts = [
    `${formatMoney(computed.currentMonthlyPayment)} / ${t.common.month}`,
    `${t.loans.remainingBalance}: ${formatMoney(computed.remainingBalance)}`,
    ...(rateLabel ? [`${t.loans.annualRate}: ${rateLabel}`] : []),
    `${t.loans.payoff}: ${
      computed.payoffMonth
        ? formatMonthKey(computed.payoffMonth.year, computed.payoffMonth.month)
        : t.loans.noPayoff
    }`,
  ];
  const menuItems = [
    {
      label: t.common.edit,
      icon: <Pencil className="size-4" />,
      onSelect: onEdit,
    },
    {
      label: t.loans.addPause,
      icon: <CirclePause className="size-4" />,
      onSelect: onAddPause,
    },
    {
      label: t.loans.addRepayment,
      icon: <HandCoins className="size-4" />,
      onSelect: onAddRepayment,
    },
    {
      label: t.loans.markPaidOff,
      icon: <Check className="size-4" />,
      onSelect: () => onSetStatus(LoanStatuses.PaidOff),
    },
    {
      label: t.loans.closeLoan,
      icon: <Ban className="size-4" />,
      onSelect: () => onSetStatus(LoanStatuses.Closed),
    },
    { kind: "separator" as const },
    {
      label: t.common.delete,
      icon: <Trash2 className="size-4" />,
      variant: "danger" as const,
      onSelect: onDelete,
    },
  ];

  return (
    <div className="flex flex-col px-4 py-3">
      <div
        className="flex cursor-pointer items-center gap-3"
        onClick={() => setExpanded((wasExpanded) => !wasExpanded)}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="truncate font-medium">{loan.name}</span>
            {loan.lender && (
              <span className="truncate text-sm text-muted-foreground">
                {loan.lender}
              </span>
            )}
            <Badge variant="info">{typeLabel}</Badge>
            <Badge variant={STATUS_VARIANTS[computed.derivedStatus]}>
              {statusLabel}
            </Badge>
          </div>
          <span className="flex flex-wrap gap-x-1 text-xs text-muted-foreground tnum">
            {metaParts.map((part, index) => (
              <span key={index} className="whitespace-nowrap">
                {index > 0 && "· "}
                {part}
              </span>
            ))}
          </span>
          <div className="flex items-center gap-2">
            <ProgressBar
              value={computed.progress}
              max={1}
              className="max-w-56"
            />
            {paymentsLeft !== null && (
              <span className="shrink-0 text-xs text-muted-foreground tnum">
                {t.loans.paymentsLeft.replace("{n}", String(paymentsLeft))}
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span onClick={(event) => event.stopPropagation()}>
            <DropdownMenu
              align="end"
              trigger={
                <IconButton label={t.common.more}>
                  <MoreHorizontal />
                </IconButton>
              }
              items={menuItems}
            />
          </span>
          <IconButton label={t.common.more}>
            <ChevronDown
              className={cn("transition-transform", expanded && "rotate-180")}
            />
          </IconButton>
        </div>
      </div>
      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-in-out",
          expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="overflow-hidden">
          <div className="flex flex-col gap-4 pt-3">
            {loan.type === LoanTypes.Amortized && (
              <p className="text-sm text-muted-foreground tnum">
                {t.loans.totalInterest}: {formatMoney(computed.totalInterest)}
              </p>
            )}

            {loan.pauses.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium text-muted-foreground">
                  {t.loans.pausesTitle}
                </span>
                {loan.pauses.map((pause) => (
                  <LoanSubItem
                    key={pause.id}
                    title={`${formatMonthKey(pause.startYear, pause.startMonth)} – ${
                      pause.endYear !== null && pause.endMonth !== null
                        ? formatMonthKey(pause.endYear, pause.endMonth)
                        : t.loans.openEnded
                    }`}
                    onEdit={() => onEditPause(pause)}
                    onDelete={() => onDeletePause(pause)}
                  />
                ))}
              </div>
            )}

            {loan.events.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium text-muted-foreground">
                  {t.loans.repaymentsTitle}
                </span>
                {loan.events.map((event) => (
                  <LoanSubItem
                    key={event.id}
                    title={formatMonthKey(event.year, event.month)}
                    meta={`${formatMoney(event.amount)} · ${
                      event.strategy === RepaymentStrategies.ShortenTerm
                        ? t.loans.strategyShorten
                        : t.loans.strategyReduce
                    }`}
                    onEdit={() => onEditRepayment(event)}
                    onDelete={() => onDeleteRepayment(event)}
                  />
                ))}
              </div>
            )}

            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium text-muted-foreground">
                {t.loans.linkedTransactions}
              </span>
              {loan.linkedTransactions.length === 0 ? (
                <span className="text-sm text-muted-foreground">
                  {t.loans.noLinked}
                </span>
              ) : (
                loan.linkedTransactions.map((transaction) => (
                  <div key={transaction.id} className="flex items-center gap-2">
                    <span className="flex-1 truncate text-sm tnum">
                      {formatTransactionDate(transaction.date)}
                      {" · "}
                      {transaction.businessName}
                      {" · "}
                      {formatMoney(transaction.amount)}
                    </span>
                    <IconButton
                      label={t.loans.unlink}
                      onClick={() => onUnlinkTransaction(transaction.id)}
                    >
                      <Link2Off />
                    </IconButton>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
