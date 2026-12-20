"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { useI18n } from "@/lib/i18n/context";
import { formatMoney } from "@/lib/utils";
import { spitzerMonthlyPayment } from "@/lib/loans";
import { MoneyField } from "@/components/ui/form/money-field";
import { NumberField } from "@/components/ui/form/number-field";

export function AmortizedLoanFields() {
  const { t } = useI18n();
  const { control } = useFormContext();
  const principal = useWatch({ control, name: "principal" });
  const annualRatePct = useWatch({ control, name: "annualRatePct" });
  const termMonths = useWatch({ control, name: "termMonths" });

  const computedPayment =
    typeof principal === "number" &&
    typeof annualRatePct === "number" &&
    typeof termMonths === "number" &&
    termMonths > 0
      ? spitzerMonthlyPayment(principal, annualRatePct, termMonths)
      : null;

  return (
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
  );
}
