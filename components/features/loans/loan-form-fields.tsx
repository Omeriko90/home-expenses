"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { useI18n } from "@/lib/i18n/context";
import { formatMoney } from "@/lib/utils";
import { spitzerMonthlyPayment } from "@/lib/loans";
import { TextField } from "@/components/ui/form/text-field";
import { MoneyField } from "@/components/ui/form/money-field";
import { NumberField } from "@/components/ui/form/number-field";
import { SelectField } from "@/components/ui/form/select-field";
import { MonthYearField } from "@/components/ui/form/month-year-field";
import { CheckboxField } from "@/components/ui/form/checkbox-field";
import { LoanTermSelections, LoanTypes } from "./types";

export function LoanFormFields({ isEditing }: { isEditing: boolean }) {
  const { t } = useI18n();
  const { control, clearErrors } = useFormContext();
  const type = useWatch({ control, name: "type" });
  const termSelection = useWatch({ control, name: "termSelection" });
  const matchEnabled = useWatch({ control, name: "matchEnabled" });
  const principal = useWatch({ control, name: "principal" });
  const annualRatePct = useWatch({ control, name: "annualRatePct" });
  const termMonths = useWatch({ control, name: "termMonths" });

  const computedPayment =
    type === LoanTypes.Amortized &&
    typeof principal === "number" &&
    typeof annualRatePct === "number" &&
    typeof termMonths === "number" &&
    termMonths > 0
      ? spitzerMonthlyPayment(principal, annualRatePct, termMonths)
      : null;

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
      ) : (
        <>
          <MoneyField name="principal" label={t.loans.principal} required />
          <div className="grid grid-cols-2 gap-4">
            <NumberField
              name="annualRatePct"
              label={t.loans.annualRate}
              required
              min={0}
              max={100}
              step={0.1}
            />
            <NumberField
              name="termMonths"
              label={t.loans.termMonths}
              required
              min={1}
              max={1200}
            />
          </div>
          {computedPayment !== null && (
            <p className="text-sm text-muted-foreground tnum">
              {t.loans.computedPayment}:{" "}
              {formatMoney(computedPayment, { decimals: true })}
            </p>
          )}
        </>
      )}

      <CheckboxField name="matchEnabled" label={t.loans.matchRule} />
      {matchEnabled && (
        <>
          <TextField name="matchPattern" label={t.loans.matchPattern} required />
          <div className="grid grid-cols-2 gap-4">
            <SelectField
              name="matchType"
              label={t.loans.matchType}
              options={[
                { value: "CONTAINS", label: t.loans.matchContains },
                { value: "EXACT", label: t.loans.matchExact },
              ]}
            />
            <MoneyField name="matchAmount" label={t.loans.matchAmount} />
          </div>
          <p className="text-xs text-muted-foreground">{t.loans.matchHint}</p>
        </>
      )}

      <TextField name="note" label={t.loans.note} />
    </>
  );
}
