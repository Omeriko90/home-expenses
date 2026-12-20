"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { useI18n } from "@/lib/i18n/context";
import { MoneyField } from "@/components/ui/form/money-field";
import { NumberField } from "@/components/ui/form/number-field";
import { SelectField } from "@/components/ui/form/select-field";
import { MonthYearField } from "@/components/ui/form/month-year-field";
import { LoanTermSelections } from "./types";

export function FixedLoanFields() {
  const { t } = useI18n();
  const { control, clearErrors } = useFormContext();
  const termSelection = useWatch({ control, name: "termSelection" });

  return (
    <>
      <MoneyField
        name="monthlyPayment"
        label={t.loans.monthlyPayment}
        required
      />
      <SelectField
        name="termSelection"
        label={t.loans.endMonth}
        options={[
          { value: LoanTermSelections.Count, label: t.loans.termByCount },
          { value: LoanTermSelections.EndDate, label: t.loans.termByEnd },
        ]}
        onValueChange={() => clearErrors(["totalPayments", "end"])}
      />
      {termSelection === LoanTermSelections.Count ? (
        <NumberField
          name="totalPayments"
          label={t.loans.totalPayments}
          required
          min={1}
          max={1200}
        />
      ) : (
        <MonthYearField name="end" />
      )}
    </>
  );
}
