"use client";

import { useMemo, useTransition } from "react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n/context";
import { createLoanOffer, updateLoanOffer } from "@/app/actions/loans";
import {
  createLoanOfferFormSchema,
  type LoanOfferFormValues,
  type LoanOfferInput,
} from "@/lib/schemas/loans";
import { FormDialog } from "@/components/ui/form/form-dialog";
import { OfferFormFields } from "./offer-form-fields";
import { LoanRateTypes, type OfferRow } from "./types";

function mapFormValuesToOfferInput(values: LoanOfferFormValues): LoanOfferInput {
  const isPrime = values.rateType === LoanRateTypes.Prime;
  return {
    name: values.name,
    lender: values.lender.trim() || null,
    principal: values.principal ?? 0,
    termMonths: values.termMonths ?? 1,
    rateType: values.rateType,
    annualRatePct: isPrime ? null : (values.annualRatePct ?? null),
    spreadPct: isPrime ? (values.spreadPct ?? null) : null,
    note: values.note.trim() || null,
  };
}

export function OfferForm({
  open,
  onClose,
  offer,
  currentBoiRatePct,
}: {
  open: boolean;
  onClose: () => void;
  offer?: OfferRow | null;
  currentBoiRatePct: number | null;
}) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const schema = useMemo(() => createLoanOfferFormSchema(t), [t]);
  const isEditing = offer != null;

  function handleSubmit(values: LoanOfferFormValues) {
    const offerInput = mapFormValuesToOfferInput(values);
    startTransition(async () => {
      if (offer) await updateLoanOffer(offer.id, offerInput);
      else await createLoanOffer(offerInput);
      toast.success(t.common.save);
      onClose();
    });
  }

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={isEditing ? t.loans.offers.edit : t.loans.offers.add}
      schema={schema}
      defaultValues={{
        name: offer?.name ?? "",
        lender: offer?.lender ?? "",
        principal: offer?.principal ?? undefined,
        termMonths: offer?.termMonths ?? undefined,
        rateType: offer?.rateType ?? LoanRateTypes.Fixed,
        annualRatePct: offer?.annualRatePct ?? undefined,
        spreadPct: offer?.spreadPct ?? undefined,
        note: offer?.note ?? "",
      }}
      onSubmit={handleSubmit}
      pending={pending}
    >
      <OfferFormFields currentBoiRatePct={currentBoiRatePct} />
    </FormDialog>
  );
}
