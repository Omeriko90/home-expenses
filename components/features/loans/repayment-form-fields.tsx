"use client";

import { useMemo } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { useI18n } from "@/lib/i18n/context";
import { formatMoney, shortMonths } from "@/lib/utils";
import {
  computeLoan,
  type RepaymentEventSpec,
} from "@/lib/loans";
import type { MonthYear } from "@/lib/schemas/common";
import { TextField } from "@/components/ui/form/text-field";
import { MoneyField } from "@/components/ui/form/money-field";
import { NumberField } from "@/components/ui/form/number-field";
import { SelectField } from "@/components/ui/form/select-field";
import { MonthYearField } from "@/components/ui/form/month-year-field";
import {
  LoanTypes,
  RepaymentStrategies,
  type LoanRow,
  type MonthKey,
  type RateChange,
  type RepaymentRow,
  type RepaymentStrategyValue,
} from "./types";

export function RepaymentFormFields({
  loan,
  editing,
  asOf,
  rateHistory,
}: {
  loan: LoanRow;
  editing: RepaymentRow | null;
  asOf: MonthKey;
  rateHistory: RateChange[];
}) {
  const { t, locale } = useI18n();
  const { control } = useFormContext();
  const date = useWatch({ control, name: "date" }) as MonthYear;
  const amount = useWatch({ control, name: "amount" });
  const strategy = useWatch({
    control,
    name: "strategy",
  }) as RepaymentStrategyValue;
  const newRemainingPayments = useWatch({
    control,
    name: "newRemainingPayments",
  });

  const showRemainingPayments =
    loan.type === LoanTypes.Fixed &&
    strategy === RepaymentStrategies.ShortenTerm;

  const preview = useMemo(() => {
    if (typeof amount !== "number" || amount <= 0 || !date) return null;
    const hypothetical: RepaymentEventSpec = {
      year: date.year,
      month: date.month,
      amount,
      strategy,
      newRemainingPayments:
        showRemainingPayments && typeof newRemainingPayments === "number"
          ? newRemainingPayments
          : null,
    };
    const existingEvents: RepaymentEventSpec[] = loan.events.map((event) =>
      event.id === editing?.id
        ? hypothetical
        : {
            year: event.year,
            month: event.month,
            amount: event.amount,
            strategy: event.strategy,
            newRemainingPayments: event.newRemainingPayments,
          },
    );
    const previewEvents = editing
      ? existingEvents
      : [...existingEvents, hypothetical];
    const computation = computeLoan(
      {
        type: loan.type,
        status: loan.status,
        startYear: loan.startYear,
        startMonth: loan.startMonth,
        monthlyPayment: loan.monthlyPayment,
        totalPayments: loan.totalPayments,
        principal: loan.principal,
        annualRatePct: loan.annualRatePct,
        rateType: loan.rateType,
        spreadPct: loan.spreadPct,
        termMonths: loan.termMonths,
      },
      loan.pauses,
      previewEvents,
      asOf,
      rateHistory,
    );
    if (strategy === RepaymentStrategies.ReducePayment) {
      const eventIndex = date.year * 12 + (date.month - 1);
      const nextEntry = computation.schedule.find(
        (entry) =>
          entry.year * 12 + (entry.month - 1) > eventIndex &&
          !entry.paused &&
          entry.payment > 0,
      );
      return nextEntry
        ? t.loans.previewPayment.replace(
            "{v}",
            formatMoney(nextEntry.payment, { decimals: true }),
          )
        : null;
    }
    const payoff = computation.payoffMonth;
    return payoff
      ? t.loans.previewPayoff
          .replace("{month}", shortMonths(locale)[payoff.month - 1])
          .replace("{year}", String(payoff.year))
      : null;
  }, [
    amount,
    date,
    strategy,
    newRemainingPayments,
    showRemainingPayments,
    loan,
    editing,
    asOf,
    t,
    locale,
  ]);

  const strategyOptions = [
    {
      value: RepaymentStrategies.ShortenTerm,
      label: t.loans.strategyShorten,
    },
    {
      value: RepaymentStrategies.ReducePayment,
      label: t.loans.strategyReduce,
    },
  ];

  return (
    <>
      <MonthYearField name="date" label={t.common.month} />
      <MoneyField name="amount" label={t.common.amount} required />
      <SelectField
        name="strategy"
        label={t.loans.strategy}
        options={strategyOptions}
      />
      {showRemainingPayments && (
        <NumberField
          name="newRemainingPayments"
          label={t.loans.newRemainingPayments}
          min={1}
          max={1200}
        />
      )}
      {preview && (
        <p className="text-sm text-muted-foreground tnum">{preview}</p>
      )}
      <TextField name="note" label={t.loans.note} />
    </>
  );
}
