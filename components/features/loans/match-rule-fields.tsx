"use client";

import { useI18n } from "@/lib/i18n/context";
import { MatchTypes } from "@/lib/schemas/loans";
import { TextField } from "@/components/ui/form/text-field";
import { MoneyField } from "@/components/ui/form/money-field";
import { SelectField } from "@/components/ui/form/select-field";

export function MatchRuleFields() {
  const { t } = useI18n();

  return (
    <>
      <TextField name="matchPattern" label={t.loans.matchPattern} required />
      <div className="grid grid-cols-2 gap-4">
        <SelectField
          name="matchType"
          label={t.loans.matchType}
          options={[
            { value: MatchTypes.Contains, label: t.loans.matchContains },
            { value: MatchTypes.Exact, label: t.loans.matchExact },
          ]}
        />
        <MoneyField name="matchAmount" label={t.loans.matchAmount} />
      </div>
      <p className="text-xs text-muted-foreground">{t.loans.matchHint}</p>
    </>
  );
}
