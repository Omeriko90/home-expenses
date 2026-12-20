import { prisma } from "@/lib/db";

export const LOANS_CATEGORY_NAME = "הלוואות";

export async function getDebitDay(householdId: string): Promise<number> {
  const household = await prisma.household.findUniqueOrThrow({
    where: { id: householdId },
    select: { debitDay: true },
  });
  return household.debitDay;
}

export async function getLoansCategoryId(householdId: string): Promise<string> {
  const existing = await prisma.category.findFirst({
    where: { householdId, isLoans: true },
    select: { id: true, archived: true },
  });
  if (existing) {
    if (existing.archived) {
      await prisma.category.update({
        where: { id: existing.id },
        data: { archived: false },
      });
    }
    return existing.id;
  }
  const category = await prisma.category.upsert({
    where: {
      householdId_name: { householdId, name: LOANS_CATEGORY_NAME },
    },
    update: { isLoans: true, archived: false },
    create: {
      householdId,
      name: LOANS_CATEGORY_NAME,
      nameEn: "Loans",
      type: "EXPENSE",
      isLoans: true,
    },
  });
  return category.id;
}
