"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { idSchema } from "@/lib/validate";
import { billingPeriod } from "@/lib/billing";
import { getDebitDay } from "@/lib/household";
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

export async function createTransaction(input: TransactionInput) {
  const user = await requireUser();
  const data = transactionSchema.parse(input);
  await assertCategoryInHousehold(data.categoryId, user.householdId);
  const date = new Date(data.date);
  const debitDay = await getDebitDay(user.householdId);
  await prisma.transaction.create({
    data: {
      date,
      businessName: data.businessName,
      amount: data.amount,
      categoryId: data.categoryId,
      kind: data.kind,
      note: data.note ?? null,
      ...billingPeriod(date, debitDay),
      createdByUserId: user.id,
      householdId: user.householdId,
    },
  });
  revalidatePath("/transactions");
  return { ok: true as const };
}

export async function updateTransaction(id: string, input: TransactionInput) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  const data = transactionSchema.parse(input);
  await assertCategoryInHousehold(data.categoryId, householdId);
  const date = new Date(data.date);
  const debitDay = await getDebitDay(householdId);
  await prisma.transaction.update({
    where: { id, householdId },
    data: {
      date,
      businessName: data.businessName,
      amount: data.amount,
      categoryId: data.categoryId,
      kind: data.kind,
      note: data.note ?? null,
      ...billingPeriod(date, debitDay),
    },
  });
  revalidatePath("/transactions");
  return { ok: true as const };
}

export async function deleteTransaction(id: string) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  await prisma.transaction.delete({ where: { id, householdId } });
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

  if (data.categoryId) {
    const category = await prisma.category.findFirst({
      where: { id: data.categoryId, householdId, type: "EXPENSE" },
      select: { id: true },
    });
    if (!category) throw new Error("Category not found");
  }

  let movedTo: { year: number; month: number } | null = null;
  let dateFields = {};
  if (data.date) {
    const date = new Date(data.date);
    const debitDay = await getDebitDay(householdId);
    movedTo = billingPeriod(date, debitDay);
    dateFields = { date, ...movedTo };
  }

  const { count } = await prisma.transaction.updateMany({
    where: { id: { in: ids }, householdId, portfolioId: null },
    data: {
      ...(data.categoryId ? { categoryId: data.categoryId } : {}),
      ...(data.kind ? { kind: data.kind } : {}),
      ...dateFields,
    },
  });
  revalidatePath("/transactions");
  return { ok: true as const, count, movedTo };
}
