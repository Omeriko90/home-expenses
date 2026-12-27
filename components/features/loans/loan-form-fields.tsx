"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { useI18n } from "@/lib/i18n/context";
import { TextField } from "@/components/ui/form/text-field";
import { SelectField } from "@/components/ui/form/select-field";
import { MonthYearField } from "@/components/ui/form/month-year-field";
import { CheckboxField } from "@/components/ui/form/checkbox-field";
import { FixedLoanFields } from "./fixed-loan-fields";
import { AmortizedLoanFields } from "./amortized-loan-fields";
import { MatchRuleFields } from "./match-rule-fields";
import { LoanTypes } from "./types";

export function LoanFormFields({
  isEditing,
  currentBoiRatePct,
}: {
  isEditing: boolean;
  currentBoiRatePct: number | null;
}) {
  const { t } = useI18n();
  const { control, clearErrors } = useFormContext();
  const type = useWatch({ control, name: "type" });
  const matchEnabled = useWatch({ control, name: "matchEnabled" });

  return (
    <>
      <TextField name="name" label={t.common.name} required />
      <TextField name="lender" label={t.loans.lender} />

      <SelectField
        name="type"
        label={t.common.type}
        disabled={isEditing}
        options={[
          { value: LoanTypes.Fixed, label: t.loans.typeFixed },
          { value: LoanTypes.Amortized, label: t.loans.typeAmortized },
        ]}
        onValueChange={() => {
          clearErrors([
            "monthlyPayment",
            "totalPayments",
            "end",
            "principal",
            "annualRatePct",
            "spreadPct",
            "termMonths",
          ]);
        }}
      />

      <MonthYearField
        name="start"
        label={t.loans.startMonth}
        hint={t.loans.startHint}
      />

      {type === LoanTypes.Fixed ? (
        <FixedLoanFields />
      ) : (
        <AmortizedLoanFields currentBoiRatePct={currentBoiRatePct} />
      )}

      <CheckboxField name="matchEnabled" label={t.loans.matchRule} />
      {matchEnabled && <MatchRuleFields />}

      <TextField name="note" label={t.loans.note} />
    </>
  );
}
