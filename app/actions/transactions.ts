"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { idSchema } from "@/lib/validate";
import { billingPeriod } from "@/lib/billing";
import { getDebitDay, getLoansCategoryId } from "@/lib/household";
import {
  transactionSchema,
  bulkTransactionPatchSchema,
  type TransactionInput,
  type BulkTransactionPatch,
} from "@/lib/schemas/transactions";

export type { TransactionInput, BulkTransactionPatch };

// The category FK is not household-scoped at the DB level — verify ownership
// before writing, as in upsertBudget.
async function assertCategoryInHousehold(
  categoryId: string,
  householdId: string,
) {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, householdId },
    select: { id: true },
  });
  if (!category) throw new Error("Category not found");
}

async function assertLoanInHousehold(
  loanId: string | null | undefined,
  householdId: string,
) {
  if (!loanId) return;
  const loan = await prisma.loan.findFirst({
    where: { id: loanId, householdId },
    select: { id: true },
  });
  if (!loan) throw new Error("Loan not found");
}

async function resolveTransactionCategoryId(
  categoryId: string,
  loanId: string | null | undefined,
  householdId: string,
): Promise<string> {
  if (loanId) return getLoansCategoryId(householdId);
  await assertCategoryInHousehold(categoryId, householdId);
  return categoryId;
}

export async function createTransaction(input: TransactionInput) {
  const user = await requireUser();
  const data = transactionSchema.parse(input);
  const [categoryId, debitDay] = await Promise.all([
    resolveTransactionCategoryId(data.categoryId, data.loanId, user.householdId),
    getDebitDay(user.householdId),
    assertLoanInHousehold(data.loanId, user.householdId),
  ]);
  const date = new Date(data.date);
  const movedTo = billingPeriod(date, debitDay);
  await prisma.transaction.create({
    data: {
      date,
      businessName: data.businessName,
      amount: data.amount,
      categoryId,
      kind: data.kind,
      note: data.note ?? null,
      loanId: data.loanId ?? null,
      ...movedTo,
      createdByUserId: user.id,
      householdId: user.householdId,
    },
  });
  revalidatePath("/transactions");
  return { ok: true as const, movedTo };
}

export async function updateTransaction(id: string, input: TransactionInput) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  const data = transactionSchema.parse(input);
  const [categoryId, debitDay] = await Promise.all([
    resolveTransactionCategoryId(data.categoryId, data.loanId, householdId),
    getDebitDay(householdId),
    assertLoanInHousehold(data.loanId, householdId),
  ]);
  const date = new Date(data.date);
  const movedTo = billingPeriod(date, debitDay);
  await prisma.transaction.update({
    where: { id, householdId, portfolioId: null },
    data: {
      date,
      businessName: data.businessName,
      amount: data.amount,
      categoryId,
      kind: data.kind,
      note: data.note ?? null,
      loanId: data.loanId ?? null,
      ...movedTo,
    },
  });
  revalidatePath("/transactions");
  return { ok: true as const, movedTo };
}

export async function deleteTransaction(id: string) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  await prisma.transaction.delete({
    where: { id, householdId, portfolioId: null },
  });
  revalidatePath("/transactions");
  return { ok: true as const };
}

export async function deleteTransactions(ids: string[]) {
  const { householdId } = await requireUser();
  if (ids.length === 0) return { ok: true as const, count: 0 };
  ids.forEach((id) => idSchema.parse(id));
  const { count } = await prisma.transaction.deleteMany({
    where: { id: { in: ids }, householdId, portfolioId: null },
  });
  revalidatePath("/transactions");
  return { ok: true as const, count };
}

export async function updateTransactions(
  ids: string[],
  patch: BulkTransactionPatch,
) {
  const { householdId } = await requireUser();
  if (ids.length === 0) return { ok: true as const, count: 0 };
  ids.forEach((id) => idSchema.parse(id));
  const data = bulkTransactionPatchSchema.parse(patch);

  const [category, debitDay, loanCategoryId] = await Promise.all([
    data.categoryId
      ? prisma.category.findFirst({
          where: { id: data.categoryId, householdId, type: "EXPENSE" },
          select: { id: true },
        })
      : null,
    data.date ? getDebitDay(householdId) : null,
    data.loanId ? getLoansCategoryId(householdId) : null,
    assertLoanInHousehold(data.loanId, householdId),
  ]);
  if (data.categoryId && !category) throw new Error("Category not found");

  const movedTo =
    data.date && debitDay !== null
      ? billingPeriod(new Date(data.date), debitDay)
      : null;

  const { count } = await prisma.transaction.updateMany({
    where: { id: { in: ids }, householdId, portfolioId: null },
    data: {
      ...(data.categoryId ? { categoryId: data.categoryId } : {}),
      ...(data.kind ? { kind: data.kind } : {}),
      ...(data.date && movedTo ? { date: new Date(data.date), ...movedTo } : {}),
      ...(data.loanId !== undefined ? { loanId: data.loanId } : {}),
      ...(loanCategoryId ? { categoryId: loanCategoryId } : {}),
    },
  });
  revalidatePath("/transactions");
  return { ok: true as const, count, movedTo };
}
