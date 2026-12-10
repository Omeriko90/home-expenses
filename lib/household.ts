import { prisma } from "@/lib/db";

export async function getDebitDay(householdId: string): Promise<number> {
  const household = await prisma.household.findUniqueOrThrow({
    where: { id: householdId },
    select: { debitDay: true },
  });
  return household.debitDay;
}
