import { prisma } from "@/lib/db";
import { resolveYearLoose, resolveMonth } from "@/lib/years";
import { requireUser } from "@/lib/session";
import { currentBillingMonth } from "@/lib/billing";
import { getDebitDay } from "@/lib/household";
import { LoanStatuses } from "@/lib/schemas/loans";
import { TransactionsView } from "@/components/features/transactions/transactions-view";

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string }>;
}) {
  const sp = await searchParams;
  const { householdId } = await requireUser();
  const debitDay = await getDebitDay(householdId);
  const year = resolveYearLoose(sp.year, currentBillingMonth(debitDay).year);

  const monthsWithData = (
    await prisma.transaction.findMany({
      where: { year, householdId, portfolioId: null },
      distinct: ["month"],
      select: { month: true },
    })
  ).map((m) => m.month);
  const month = resolveMonth(monthsWithData, year, sp.month, debitDay);

  const [categories, transactions, loans] = await Promise.all([
    prisma.category.findMany({
      where: { householdId },
      orderBy: [{ archived: "asc" }, { name: "asc" }],
    }),
    prisma.transaction.findMany({
      where: { year, month, householdId, portfolioId: null },
      orderBy: { date: "desc" },
      include: {
        category: { select: { name: true } },
        loan: { select: { name: true } },
      },
    }),
    prisma.loan.findMany({
      where: { householdId, status: LoanStatuses.Active },
      select: { id: true, name: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const rows = transactions.map((t) => ({
    id: t.id,
    date: t.date.toISOString(),
    businessName: t.businessName,
    amount: Number(t.amount),
    categoryId: t.categoryId,
    categoryName: t.category.name,
    kind: t.kind,
    month: t.month,
    note: t.note,
    loanId: t.loanId,
    loanName: t.loan?.name ?? null,
  }));

  const cats = categories.map((c) => ({
    id: c.id,
    name: c.name,
    type: c.type,
    archived: c.archived,
  }));

  return (
    <TransactionsView
      year={year}
      month={month}
      debitDay={debitDay}
      categories={cats}
      rows={rows}
      loans={loans}
    />
  );
}
