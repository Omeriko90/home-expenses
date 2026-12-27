"use client";

import { useMemo, useTransition } from "react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n/context";
import { addRepaymentEvent, updateRepaymentEvent } from "@/app/actions/loans";
import {
  createRepaymentFormSchema,
  type RepaymentEventInput,
  type RepaymentFormValues,
} from "@/lib/schemas/loans";
import { FormDialog } from "@/components/ui/form/form-dialog";
import { RepaymentFormFields } from "./repayment-form-fields";
import {
  LoanTypes,
  RepaymentStrategies,
  type LoanRow,
  type MonthKey,
  type RateChange,
  type RepaymentRow,
} from "./types";

export function RepaymentDialog({
  open,
  onClose,
  loan,
  editing,
  asOf,
  rateHistory,
}: {
  open: boolean;
  onClose: () => void;
  loan: LoanRow;
  editing: RepaymentRow | null;
  asOf: MonthKey;
  rateHistory: RateChange[];
}) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const loanStart = useMemo(
    () => ({ year: loan.startYear, month: loan.startMonth }),
    [loan.startYear, loan.startMonth],
  );
  const schema = useMemo(
    () => createRepaymentFormSchema(t, loanStart),
    [t, loanStart],
  );
  const defaultDate =
    asOf.year * 12 + asOf.month < loanStart.year * 12 + loanStart.month
      ? loanStart
      : asOf;

  function handleSubmit(values: RepaymentFormValues) {
    const isShortenFixed =
      loan.type === LoanTypes.Fixed &&
      values.strategy === RepaymentStrategies.ShortenTerm;
    const repaymentInput: RepaymentEventInput = {
      year: values.date.year,
      month: values.date.month,
      amount: values.amount,
      strategy: values.strategy,
      newRemainingPayments: isShortenFixed
        ? (values.newRemainingPayments ?? null)
        : null,
      note: values.note.trim() || null,
    };
    startTransition(async () => {
      const res = editing
        ? await updateRepaymentEvent(editing.id, repaymentInput)
        : await addRepaymentEvent(loan.id, repaymentInput);
      if ("error" in res) {
        toast.error(
          res.error === "beforeLoanStart"
            ? t.errors.beforeLoanStart
            : t.loans.duplicateRepayment,
        );
        return;
      }
      toast.success(t.common.save);
      onClose();
    });
  }

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={editing ? t.loans.editRepayment : t.loans.addRepayment}
      schema={schema}
      defaultValues={{
        date: {
          year: editing?.year ?? defaultDate.year,
          month: editing?.month ?? defaultDate.month,
        },
        amount: editing?.amount ?? undefined,
        strategy: editing?.strategy ?? RepaymentStrategies.ShortenTerm,
        newRemainingPayments: editing?.newRemainingPayments ?? undefined,
        note: editing?.note ?? "",
      }}
      onSubmit={handleSubmit}
      pending={pending}
    >
      <RepaymentFormFields
        loan={loan}
        editing={editing}
        asOf={asOf}
        rateHistory={rateHistory}
      />
    </FormDialog>
  );
}
