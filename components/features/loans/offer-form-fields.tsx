"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { useI18n } from "@/lib/i18n/context";
import { formatMoney } from "@/lib/utils";
import { effectivePrimeRatePct, spitzerMonthlyPayment } from "@/lib/loans";
import { TextField } from "@/components/ui/form/text-field";
import { MoneyField } from "@/components/ui/form/money-field";
import { NumberField } from "@/components/ui/form/number-field";
import { SelectField } from "@/components/ui/form/select-field";
import { LoanRateTypes } from "./types";

export function OfferFormFields({
  currentBoiRatePct,
}: {
  currentBoiRatePct: number | null;
}) {
  const { t } = useI18n();
  const { control, clearErrors } = useFormContext();
  const principal = useWatch({ control, name: "principal" });
  const rateType = useWatch({ control, name: "rateType" });
  const annualRatePct = useWatch({ control, name: "annualRatePct" });
  const spreadPct = useWatch({ control, name: "spreadPct" });
  const termMonths = useWatch({ control, name: "termMonths" });

  const isPrime = rateType === LoanRateTypes.Prime;
  const effectiveRatePct = isPrime
    ? typeof spreadPct === "number"
      ? effectivePrimeRatePct(currentBoiRatePct ?? 0, spreadPct)
      : null
    : typeof annualRatePct === "number"
      ? annualRatePct
      : null;

  const computedPayment =
    typeof principal === "number" &&
    effectiveRatePct !== null &&
    typeof termMonths === "number" &&
    termMonths > 0
      ? spitzerMonthlyPayment(principal, effectiveRatePct, termMonths)
      : null;

  return (
    <>
      <TextField name="name" label={t.common.name} required />
      <TextField name="lender" label={t.loans.lender} />
      <MoneyField name="principal" label={t.loans.principal} required />
      <SelectField
        name="rateType"
        label={t.loans.rateMode}
        options={[
          { value: LoanRateTypes.Fixed, label: t.loans.rateModeFixed },
          { value: LoanRateTypes.Prime, label: t.loans.rateModePrime },
        ]}
        onValueChange={() => {
          clearErrors(["annualRatePct", "spreadPct"]);
        }}
      />
      <div className="grid grid-cols-2 gap-4">
        {isPrime ? (
          <NumberField
            name="spreadPct"
            label={t.loans.spread}
            required
            min={-10}
            max={10}
            step={0.05}
          />
        ) : (
          <NumberField
            name="annualRatePct"
            label={t.loans.annualRate}
            required
            min={0}
            max={100}
            step={0.1}
          />
        )}
        <NumberField
          name="termMonths"
          label={t.loans.termMonths}
          required
          min={1}
          max={1200}
        />
      </div>
      {isPrime && effectiveRatePct !== null && (
        <p className="text-sm text-muted-foreground tnum">
          {t.loans.currentEffectiveRate}: {effectiveRatePct.toFixed(2)}%
        </p>
      )}
      {computedPayment !== null && (
        <p className="text-sm text-muted-foreground tnum">
          {(isPrime ? t.loans.computedPaymentAtCurrentRate : t.loans.computedPayment)}
          : {formatMoney(computedPayment, { decimals: true })}
        </p>
      )}
      <TextField name="note" label={t.loans.note} />
    </>
  );
}
