"use client";

import { useWatch } from "react-hook-form";
import { useI18n } from "@/lib/i18n/context";
import type { AutocompleteOption } from "@/components/shared/autocomplete";
import { AutocompleteField } from "@/components/ui/form/autocomplete-field";

export function LoanAwareCategoryField({
  options,
}: {
  options: AutocompleteOption[];
}) {
  const { t } = useI18n();
  const loanId = useWatch({ name: "loanId" });
  const hasLoan = typeof loanId === "string" && loanId.length > 0;

  return (
    <AutocompleteField
      name="categoryId"
      label={t.common.category}
      options={options}
      placeholder={t.common.category}
      required={!hasLoan}
      disabled={hasLoan}
      hint={hasLoan ? t.transactions.loanCategoryHint : undefined}
    />
  );
}
