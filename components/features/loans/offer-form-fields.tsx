"use client";

import { useI18n } from "@/lib/i18n/context";
import { TextField } from "@/components/ui/form/text-field";
import { AmortizedLoanFields } from "./amortized-loan-fields";

export function OfferFormFields({
  currentBoiRatePct,
}: {
  currentBoiRatePct: number | null;
}) {
  const { t } = useI18n();

  return (
    <>
      <TextField name="name" label={t.common.name} required />
      <TextField name="lender" label={t.loans.lender} />
      <AmortizedLoanFields currentBoiRatePct={currentBoiRatePct} />
      <TextField name="note" label={t.loans.note} />
    </>
  );
}
