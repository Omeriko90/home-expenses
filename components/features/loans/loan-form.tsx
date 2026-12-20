"use client";

import { useMemo, useTransition } from "react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n/context";
import { createLoan, updateLoan } from "@/app/actions/loans";
import {
  createLoanFormSchema,
  type LoanFormValues,
  type LoanInput,
} from "@/lib/schemas/loans";
import { monthIndex } from "@/lib/schemas/common";
import { FormDialog } from "@/components/ui/form/form-dialog";
import { LoanFormFields } from "./loan-form-fields";
import { LoanTermSelections, LoanTypes, type LoanRow } from "./types";

function resolveTotalPayments(values: LoanFormValues): number | null {
  if (values.type !== LoanTypes.Fixed) return null;
  if (values.termSelection === LoanTermSelections.Count)
    return values.totalPayments ?? null;
  return monthIndex(values.end) - monthIndex(values.start) + 1;
}

export function LoanForm({
  open,
  onClose,
  editing,
}: {
  open: boolean;
  onClose: () => void;
  editing: LoanRow | null;
}) {
  const { t } = useI18n();
  const now = new Date();
  const [pending, startTransition] = useTransition();
  const schema = useMemo(() => createLoanFormSchema(t), [t]);

  function handleSubmit(values: LoanFormValues) {
    const isFixed = values.type === LoanTypes.Fixed;
    const loanInput: LoanInput = {
      name: values.name,
      lender: values.lender.trim() || null,
      type: values.type,
      startYear: values.start.year,
      startMonth: values.start.month,
      monthlyPayment: isFixed ? (values.monthlyPayment ?? null) : null,
      totalPayments: resolveTotalPayments(values),
      principal: isFixed ? null : (values.principal ?? null),
      annualRatePct: isFixed ? null : (values.annualRatePct ?? null),
      termMonths: isFixed ? null : (values.termMonths ?? null),
      matchPattern: values.matchEnabled ? values.matchPattern : null,
      matchType: values.matchEnabled ? values.matchType : null,
      matchAmount: values.matchEnabled ? (values.matchAmount ?? null) : null,
      note: values.note.trim() || null,
    };
    startTransition(async () => {
      if (editing) await updateLoan(editing.id, loanInput);
      else await createLoan(loanInput);
      toast.success(t.common.save);
      onClose();
    });
  }

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={editing ? t.loans.edit : t.loans.add}
      schema={schema}
      defaultValues={{
        name: editing?.name ?? "",
        lender: editing?.lender ?? "",
        type: editing?.type ?? LoanTypes.Fixed,
        start: {
          year: editing?.startYear ?? now.getFullYear(),
          month: editing?.startMonth ?? now.getMonth() + 1,
        },
        termSelection: LoanTermSelections.Count,
        monthlyPayment: editing?.monthlyPayment ?? undefined,
        totalPayments: editing?.totalPayments ?? undefined,
        end: {
          year: now.getFullYear() + 1,
          month: now.getMonth() + 1,
        },
        principal: editing?.principal ?? undefined,
        annualRatePct: editing?.annualRatePct ?? undefined,
        termMonths: editing?.termMonths ?? undefined,
        matchEnabled: editing?.matchPattern != null,
        matchPattern: editing?.matchPattern ?? "",
        matchType: editing?.matchType ?? "CONTAINS",
        matchAmount: editing?.matchAmount ?? undefined,
        note: editing?.note ?? "",
      }}
      onSubmit={handleSubmit}
      pending={pending}
    >
      <LoanFormFields isEditing={editing !== null} />
    </FormDialog>
  );
}
