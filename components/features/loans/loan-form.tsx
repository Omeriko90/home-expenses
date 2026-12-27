"use client";

import { useMemo, useTransition } from "react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n/context";
import { createLoan, updateLoan } from "@/app/actions/loans";
import {
  createLoanFormSchema,
  MatchTypes,
  type LoanFormValues,
  type LoanInput,
} from "@/lib/schemas/loans";
import { monthIndex } from "@/lib/schemas/common";
import { FormDialog } from "@/components/ui/form/form-dialog";
import { LoanFormFields } from "./loan-form-fields";
import {
  LoanRateTypes,
  LoanTermSelections,
  LoanTypes,
  type LoanRow,
  type OfferRow,
} from "./types";

function resolveTotalPayments(values: LoanFormValues): number | null {
  if (values.type !== LoanTypes.Fixed) return null;
  if (values.termSelection === LoanTermSelections.Count)
    return values.totalPayments ?? null;
  return monthIndex(values.end) - monthIndex(values.start) + 1;
}

function mapFormValuesToLoanInput(values: LoanFormValues): LoanInput {
  const isFixed = values.type === LoanTypes.Fixed;
  const isPrime = !isFixed && values.rateType === LoanRateTypes.Prime;
  return {
    name: values.name,
    lender: values.lender.trim() || null,
    type: values.type,
    startYear: values.start.year,
    startMonth: values.start.month,
    monthlyPayment: isFixed ? (values.monthlyPayment ?? null) : null,
    totalPayments: resolveTotalPayments(values),
    principal: isFixed ? null : (values.principal ?? null),
    annualRatePct: isFixed || isPrime ? null : (values.annualRatePct ?? null),
    rateType: isPrime ? LoanRateTypes.Prime : LoanRateTypes.Fixed,
    spreadPct: isPrime ? (values.spreadPct ?? null) : null,
    termMonths: isFixed ? null : (values.termMonths ?? null),
    matchPattern: values.matchEnabled ? values.matchPattern : null,
    matchType: values.matchEnabled ? values.matchType : null,
    matchAmount: values.matchEnabled ? (values.matchAmount ?? null) : null,
    note: values.note.trim() || null,
  };
}

export function LoanForm({
  open,
  onClose,
  loan,
  currentBoiRatePct,
  prefill,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  loan?: LoanRow | null;
  currentBoiRatePct: number | null;
  prefill?: OfferRow | null;
  onCreated?: () => void;
}) {
  const { t } = useI18n();
  const now = new Date();
  const [pending, startTransition] = useTransition();
  const schema = useMemo(() => createLoanFormSchema(t), [t]);
  const isEditing = loan != null;
  const seed = loan ?? (prefill ? { ...prefill, type: LoanTypes.Amortized } : null);

  function handleSubmit(values: LoanFormValues) {
    const loanInput = mapFormValuesToLoanInput(values);
    startTransition(async () => {
      if (loan) await updateLoan(loan.id, loanInput);
      else {
        await createLoan(loanInput);
        onCreated?.();
      }
      toast.success(t.common.save);
      onClose();
    });
  }

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={isEditing ? t.loans.edit : t.loans.add}
      schema={schema}
      defaultValues={{
        name: seed?.name ?? "",
        lender: seed?.lender ?? "",
        type: seed?.type ?? LoanTypes.Fixed,
        start: {
          year: loan?.startYear ?? now.getFullYear(),
          month: loan?.startMonth ?? now.getMonth() + 1,
        },
        termSelection: LoanTermSelections.Count,
        monthlyPayment: loan?.monthlyPayment ?? undefined,
        totalPayments: loan?.totalPayments ?? undefined,
        end: {
          year: now.getFullYear() + 1,
          month: now.getMonth() + 1,
        },
        principal: seed?.principal ?? undefined,
        rateType: seed?.rateType ?? LoanRateTypes.Fixed,
        annualRatePct: seed?.annualRatePct ?? undefined,
        spreadPct: seed?.spreadPct ?? undefined,
        termMonths: seed?.termMonths ?? undefined,
        matchEnabled: loan?.matchPattern != null,
        matchPattern: loan?.matchPattern ?? "",
        matchType: loan?.matchType ?? MatchTypes.Contains,
        matchAmount: loan?.matchAmount ?? undefined,
        note: seed?.note ?? "",
      }}
      onSubmit={handleSubmit}
      pending={pending}
    >
      <LoanFormFields
        isEditing={isEditing}
        currentBoiRatePct={currentBoiRatePct}
      />
    </FormDialog>
  );
}
