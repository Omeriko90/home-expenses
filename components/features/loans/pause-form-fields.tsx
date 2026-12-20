"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { useI18n } from "@/lib/i18n/context";
import { MonthYearField } from "@/components/ui/form/month-year-field";
import { CheckboxField } from "@/components/ui/form/checkbox-field";

export function PauseFormFields() {
  const { t } = useI18n();
  const { control } = useFormContext();
  const openEnded = useWatch({ control, name: "openEnded" });

  return (
    <>
      <MonthYearField name="start" label={t.loans.pauseFrom} />
      <CheckboxField name="openEnded" label={t.loans.openEnded} />
      {!openEnded && <MonthYearField name="end" label={t.loans.pauseUntil} />}
    </>
  );
}
