"use client";

import { useMemo, useTransition } from "react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n/context";
import { toUtcDateIso } from "@/lib/billing";
import {
  createTransactionFormSchema,
  TransactionKinds,
  type TransactionFormValues,
  type TransactionInput,
} from "@/lib/schemas/transactions";
import type { AutocompleteOption } from "@/components/shared/autocomplete";
import { FormDialog } from "@/components/ui/form/form-dialog";
import { TextField } from "@/components/ui/form/text-field";
import { MoneyField } from "@/components/ui/form/money-field";
import { DateField } from "@/components/ui/form/date-field";
import { MonthDateField } from "@/components/ui/form/month-date-field";
import { SelectField } from "@/components/ui/form/select-field";
import { AutocompleteField } from "@/components/ui/form/autocomplete-field";

export type TxCategory = {
  id: string;
  name: string;
  type: "EXPENSE" | "INVESTMENT";
  archived: boolean;
};

export type TxLoanOption = {
  id: string;
  name: string;
};

export type TxRow = {
  id: string;
  date: string;
  businessName: string;
  amount: number;
  categoryId: string;
  categoryName: string;
  kind: "FIXED" | "VARIABLE";
  month: number;
  note: string | null;
  loanId?: string | null;
  loanName?: string | null;
};

export function TransactionForm({
  open,
  onClose,
  editing,
  categories,
  loans = [],
  year,
  month,
  debitDay = 1,
  title,
  mode = "transaction",
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  editing: TxRow | null;
  categories: TxCategory[];
  loans?: TxLoanOption[];
  year: number;
  month: number;
  debitDay?: number;
  title: string;
  mode?: "transaction" | "deposit";
  onSubmit: (
    input: TransactionInput,
    editingId: string | null,
  ) => Promise<unknown>;
}) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const schema = useMemo(() => createTransactionFormSchema(t), [t]);
  const isDeposit = mode === "deposit";

  function handleSubmit(values: TransactionFormValues) {
    startTransition(async () => {
      const input = {
        date: toUtcDateIso(values.date),
        businessName: values.businessName,
        amount: values.amount,
        categoryId: values.categoryId,
        kind: values.kind,
        note: values.note.trim() || null,
        loanId: values.loanId || null,
      };
      await onSubmit(input, editing?.id ?? null);
      toast.success(t.common.save);
      onClose();
    });
  }

  const options = useMemo(() => {
    const opts: AutocompleteOption[] = categories
      .filter((category) => !category.archived)
      .map((category) => ({ value: category.id, label: category.name }));
    if (editing) {
      const current = categories.find((category) => category.id === editing.categoryId);
      if (current?.archived) {
        opts.push({
          value: current.id,
          label: current.name,
          hint: t.common.archived,
        });
      }
    }
    return opts;
  }, [categories, editing, t]);

  const loanOptions = useMemo(() => {
    const opts = loans.map((loan) => ({ value: loan.id, label: loan.name }));
    if (
      editing?.loanId &&
      !loans.some((loan) => loan.id === editing.loanId)
    ) {
      opts.push({
        value: editing.loanId,
        label: `${editing.loanName ?? ""} (${t.common.archived})`,
      });
    }
    return opts;
  }, [loans, editing, t]);
  const showLoanSelect = loans.length > 0 || Boolean(editing?.loanId);

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={title}
      schema={schema}
      defaultValues={{
        date: editing
          ? new Date(editing.date)
          : new Date(Date.UTC(year, month - 1, debitDay)),
        businessName: editing?.businessName ?? "",
        amount: editing?.amount ?? undefined,
        categoryId: editing?.categoryId ?? "",
        kind: editing?.kind ?? TransactionKinds.Variable,
        note: editing?.note ?? "",
        loanId: editing?.loanId ?? "",
      }}
      onSubmit={handleSubmit}
      pending={pending}
    >
      <div className="grid grid-cols-2 gap-4">
        {isDeposit ? (
          <MonthDateField name="date" label={t.transactions.date} required />
        ) : (
          <DateField name="date" label={t.transactions.date} required />
        )}
        <MoneyField name="amount" label={t.common.amount} required />
      </div>
      <TextField
        name="businessName"
        label={isDeposit ? t.investments.depositSource : t.transactions.business}
        required
      />
      <AutocompleteField
        name="categoryId"
        label={t.common.category}
        options={options}
        placeholder={t.common.category}
        required
      />
      {!isDeposit && (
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
      {!isDeposit && showLoanSelect && (
        <SelectField
          name="loanId"
          label={t.transactions.loan}
          options={[
            { value: "", label: t.transactions.noLoan },
            ...loanOptions,
          ]}
        />
      )}
      <TextField name="note" label={t.transactions.note} />
    </FormDialog>
  );
}
