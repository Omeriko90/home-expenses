import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { getDebitDay } from "@/lib/household";
import { currentBillingMonth } from "@/lib/billing";
import { computeLoan, type MonthKey, type ScheduleEntry } from "@/lib/loans";
import { LoansView } from "@/components/features/loans/loans-view";
import {
  SCHEDULE_HORIZON_ENTRIES,
  LoanTypes,
  type LoanRow,
} from "@/components/features/loans/types";

function trimSchedule(schedule: ScheduleEntry[], asOf: MonthKey): ScheduleEntry[] {
  const asOfIndex = asOf.year * 12 + (asOf.month - 1);
  return schedule
    .filter((entry) => entry.year * 12 + (entry.month - 1) >= asOfIndex)
    .slice(0, SCHEDULE_HORIZON_ENTRIES);
}

export default async function LoansPage() {
  const { householdId } = await requireUser();
  const debitDay = await getDebitDay(householdId);
  const asOf = currentBillingMonth(debitDay);

  const loans = await prisma.loan.findMany({
    where: { householdId },
    include: {
      pauses: { orderBy: { createdAt: "asc" } },
      events: { orderBy: { createdAt: "asc" } },
      transactions: {
        orderBy: { date: "desc" },
        take: 12,
        select: { id: true, date: true, businessName: true, amount: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const rows: LoanRow[] = loans.map((loan) => {
    const monthlyPayment =
      loan.monthlyPayment === null ? null : Number(loan.monthlyPayment);
    const principal = loan.principal === null ? null : Number(loan.principal);
    const annualRatePct =
      loan.annualRatePct === null ? null : Number(loan.annualRatePct);
    const computation = computeLoan(
      {
        type: loan.type,
        status: loan.status,
        startYear: loan.startYear,
        startMonth: loan.startMonth,
        monthlyPayment,
        totalPayments: loan.totalPayments,
        principal,
        annualRatePct,
        termMonths: loan.termMonths,
      },
      loan.pauses,
      loan.events.map((event) => ({
        year: event.year,
        month: event.month,
        amount: Number(event.amount),
        strategy: event.strategy,
        newRemainingPayments: event.newRemainingPayments,
      })),
      asOf,
    );
    const initialBalance =
      loan.type === LoanTypes.Fixed
        ? (monthlyPayment ?? 0) * (loan.totalPayments ?? 0)
        : (principal ?? 0);
    const progress =
      initialBalance > 0
        ? Math.min(
            Math.max(1 - computation.remainingBalance / initialBalance, 0),
            1,
          )
        : 0;
    return {
      id: loan.id,
      name: loan.name,
      lender: loan.lender,
      type: loan.type,
      status: loan.status,
      startYear: loan.startYear,
      startMonth: loan.startMonth,
      monthlyPayment,
      totalPayments: loan.totalPayments,
      principal,
      annualRatePct,
      termMonths: loan.termMonths,
      matchPattern: loan.matchPattern,
      matchType: loan.matchType,
      matchAmount: loan.matchAmount === null ? null : Number(loan.matchAmount),
      note: loan.note,
      pauses: loan.pauses.map((pause) => ({
        id: pause.id,
        startYear: pause.startYear,
        startMonth: pause.startMonth,
        endYear: pause.endYear,
        endMonth: pause.endMonth,
      })),
      events: loan.events.map((event) => ({
        id: event.id,
        year: event.year,
        month: event.month,
        amount: Number(event.amount),
        strategy: event.strategy,
        newRemainingPayments: event.newRemainingPayments,
        note: event.note,
      })),
      computed: {
        currentMonthlyPayment: computation.currentMonthlyPayment,
        remainingBalance: computation.remainingBalance,
        payoffMonth: computation.payoffMonth,
        totalInterest: computation.totalInterest,
        derivedStatus: computation.derivedStatus,
        progress,
        schedule: trimSchedule(computation.schedule, asOf),
      },
      linkedTransactions: loan.transactions.map((transaction) => ({
        id: transaction.id,
        date: transaction.date.toISOString(),
        businessName: transaction.businessName,
        amount: Number(transaction.amount),
      })),
    };
  });

  return <LoansView loans={rows} asOf={asOf} />;
}
