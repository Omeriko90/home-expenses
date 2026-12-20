"use client";

import { useMemo, useTransition } from "react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n/context";
import { addLoanPause, updateLoanPause } from "@/app/actions/loans";
import {
  createLoanPauseFormSchema,
  type LoanPauseFormValues,
  type LoanPauseInput,
} from "@/lib/schemas/loans";
import { FormDialog } from "@/components/ui/form/form-dialog";
import { PauseFormFields } from "./pause-form-fields";
import type { LoanRow, MonthKey, PauseRow } from "./types";

export function PauseDialog({
  open,
  onClose,
  loan,
  editing,
  asOf,
}: {
  open: boolean;
  onClose: () => void;
  loan: LoanRow;
  editing: PauseRow | null;
  asOf: MonthKey;
}) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const schema = useMemo(() => createLoanPauseFormSchema(t), [t]);

  function handleSubmit(values: LoanPauseFormValues) {
    const pauseInput: LoanPauseInput = {
      startYear: values.start.year,
      startMonth: values.start.month,
      endYear: values.openEnded ? null : values.end.year,
      endMonth: values.openEnded ? null : values.end.month,
    };
    startTransition(async () => {
      if (editing) await updateLoanPause(editing.id, pauseInput);
      else await addLoanPause(loan.id, pauseInput);
      toast.success(t.common.save);
      onClose();
    });
  }

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={editing ? t.loans.editPause : t.loans.addPause}
      schema={schema}
      defaultValues={{
        start: {
          year: editing?.startYear ?? asOf.year,
          month: editing?.startMonth ?? asOf.month,
        },
        openEnded: editing ? editing.endYear === null : false,
        end: {
          year: editing?.endYear ?? asOf.year,
          month: editing?.endMonth ?? asOf.month,
        },
      }}
      onSubmit={handleSubmit}
      pending={pending}
    >
      <PauseFormFields />
    </FormDialog>
  );
}
