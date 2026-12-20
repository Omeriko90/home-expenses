"use client";

import { useMemo, useState } from "react";
import { z } from "zod";
import { useI18n } from "@/lib/i18n/context";
import { toUtcDateIso } from "@/lib/billing";
import { TransactionKinds, type BulkTransactionPatch } from "@/lib/schemas/transactions";
import type { AutocompleteOption } from "@/components/shared/autocomplete";
import { FormDialog } from "@/components/ui/form/form-dialog";
import { SelectField } from "@/components/ui/form/select-field";
import { DateField } from "@/components/ui/form/date-field";
import { AutocompleteField } from "@/components/ui/form/autocomplete-field";
import type { TxCategory, TxLoanOption } from "./transaction-form";

export const BulkEditFields = {
  Category: "category",
  Kind: "kind",
  Date: "date",
  Loan: "loan",
} as const;
export type BulkEditField =
  (typeof BulkEditFields)[keyof typeof BulkEditFields];

const UNLINK_LOAN_OPTION = "none";

export function BulkEditDialog({
  open,
  onClose,
  count,
  categories,
  loans = [],
  onSubmit,
  pending,
}: {
  open: boolean;
  onClose: () => void;
  count: number;
  categories: TxCategory[];
  loans?: TxLoanOption[];
  onSubmit: (patch: BulkTransactionPatch) => void;
  pending: boolean;
}) {
  const { t } = useI18n();
  const [field, setField] = useState<BulkEditField>(BulkEditFields.Category);
  const [selectedLoanId, setSelectedLoanId] = useState("");

  const schema = useMemo(
    () =>
      z
        .object({
          field: z.enum([
            BulkEditFields.Category,
            BulkEditFields.Kind,
            BulkEditFields.Date,
            BulkEditFields.Loan,
          ]),
          categoryId: z.string(),
          kind: z.enum([TransactionKinds.Fixed, TransactionKinds.Variable]),
          date: z.date().optional(),
          loanId: z.string(),
        })
        .superRefine((values, ctx) => {
          if (field === BulkEditFields.Category && !values.categoryId) {
            ctx.addIssue({
              code: "custom",
              message: t.errors.required,
              path: ["categoryId"],
            });
          }
          if (field === BulkEditFields.Date && !values.date) {
            ctx.addIssue({
              code: "custom",
              message: t.errors.required,
              path: ["date"],
            });
          }
          if (field === BulkEditFields.Loan && !values.loanId) {
            ctx.addIssue({
              code: "custom",
              message: t.errors.required,
              path: ["loanId"],
            });
          }
        }),
    [field, t],
  );

  const categoryOptions = useMemo<AutocompleteOption[]>(
    () =>
      categories
        .filter((category) => category.type === "EXPENSE" && !category.archived)
        .map((category) => ({ value: category.id, label: category.name })),
    [categories],
  );

  function handleSubmit(values: z.infer<typeof schema>) {
    if (field === BulkEditFields.Category) {
      onSubmit({ categoryId: values.categoryId });
    } else if (field === BulkEditFields.Kind) {
      onSubmit({ kind: values.kind });
    } else if (field === BulkEditFields.Loan) {
      onSubmit({
        loanId: values.loanId === UNLINK_LOAN_OPTION ? null : values.loanId,
      });
    } else if (values.date) {
      onSubmit({ date: toUtcDateIso(values.date) });
    }
  }

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={`${t.transactions.bulkEdit} (${count})`}
      schema={schema}
      defaultValues={{
        field: BulkEditFields.Category,
        categoryId: "",
        kind: TransactionKinds.Variable,
        date: undefined,
        loanId: "",
      }}
      onSubmit={handleSubmit}
      pending={pending}
    >
      <SelectField
        name="field"
        label={t.transactions.bulkEditField}
        options={[
          { value: BulkEditFields.Category, label: t.common.category },
          { value: BulkEditFields.Kind, label: t.transactions.kind },
          { value: BulkEditFields.Date, label: t.transactions.date },
          ...(loans.length > 0
            ? [{ value: BulkEditFields.Loan, label: t.transactions.loan }]
            : []),
        ]}
        onValueChange={(value) => setField(value as BulkEditField)}
      />
      {field === BulkEditFields.Category && (
        <AutocompleteField
          name="categoryId"
          label={t.common.category}
          options={categoryOptions}
          placeholder={t.common.category}
          required
        />
      )}
      {field === BulkEditFields.Kind && (
        <SelectField
          name="kind"
          label={t.transactions.kind}
          options={[
            {
              value: TransactionKinds.Variable,
              label: t.transactions.variable,
            },
            { value: TransactionKinds.Fixed, label: t.transactions.fixed },
          ]}
        />
      )}
      {field === BulkEditFields.Date && (
        <DateField name="date" label={t.transactions.date} required />
      )}
      {field === BulkEditFields.Loan && (
        <>
          <SelectField
            name="loanId"
            label={t.transactions.loan}
            options={[
              { value: UNLINK_LOAN_OPTION, label: t.transactions.noLoan },
              ...loans.map((loan) => ({ value: loan.id, label: loan.name })),
            ]}
            onValueChange={setSelectedLoanId}
            required
          />
          {selectedLoanId && selectedLoanId !== UNLINK_LOAN_OPTION && (
            <p className="text-xs text-muted-foreground">
              {t.transactions.loanCategoryHint}
            </p>
          )}
        </>
      )}
    </FormDialog>
  );
}
