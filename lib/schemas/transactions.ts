import { z } from "zod";
import type { Dictionary } from "@/lib/i18n/dictionaries";

export const TransactionKinds = {
  Fixed: "FIXED",
  Variable: "VARIABLE",
} as const;

export type TransactionKind =
  (typeof TransactionKinds)[keyof typeof TransactionKinds];

const transactionBaseSchema = z.object({
  date: z.string().min(1),
  businessName: z.string().min(1).max(200),
  amount: z.number(),
  categoryId: z.string(),
  kind: z.enum([TransactionKinds.Fixed, TransactionKinds.Variable]),
  note: z.string().max(500).optional().nullable(),
  loanId: z.string().min(1).optional().nullable(),
});

function requireCategoryWithoutLoan(
  values: { categoryId: string; loanId?: string | null },
  ctx: z.RefinementCtx,
  message?: string,
) {
  if (!values.loanId && !values.categoryId) {
    ctx.addIssue({ code: "custom", message, path: ["categoryId"] });
  }
}

export const transactionSchema = transactionBaseSchema.superRefine(
  (values, ctx) => requireCategoryWithoutLoan(values, ctx),
);

export type TransactionInput = z.infer<typeof transactionSchema>;

export const bulkTransactionPatchSchema = z
  .object({
    categoryId: z.string().min(1).optional(),
    kind: z
      .enum([TransactionKinds.Fixed, TransactionKinds.Variable])
      .optional(),
    date: z.string().min(1).optional(),
    loanId: z.string().min(1).nullable().optional(),
  })
  .refine((p) => p.categoryId || p.kind || p.date || p.loanId !== undefined);

export type BulkTransactionPatch = z.infer<typeof bulkTransactionPatchSchema>;

export function createTransactionFormSchema(t?: Dictionary) {
  return transactionBaseSchema
    .omit({ date: true, amount: true, note: true })
    .extend({
      date: z.date(t?.errors.required),
      amount: z.number(t?.errors.amountRequired),
      businessName: z.string().trim().min(1, t?.errors.required).max(200),
      note: z.string().max(500),
      loanId: z.string(),
    })
    .superRefine((values, ctx) =>
      requireCategoryWithoutLoan(values, ctx, t?.errors.required),
    );
}

export type TransactionFormValues = z.infer<
  ReturnType<typeof createTransactionFormSchema>
>;
