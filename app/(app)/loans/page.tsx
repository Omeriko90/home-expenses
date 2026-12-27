import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { getDebitDay } from "@/lib/household";
import { currentBillingMonth } from "@/lib/billing";
import {
  computeLoan,
  toLoanSpec,
  toRepaymentEventSpecs,
  type MonthKey,
  type ScheduleEntry,
} from "@/lib/loans";
import { ensureBoiRates, getBoiRateChanges } from "@/lib/boi-rate";
import { LoansView } from "@/components/features/loans/loans-view";
import {
  SCHEDULE_HORIZON_ENTRIES,
  LoanTypes,
  type LoanRow,
  type OfferRow,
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
  await ensureBoiRates();

  const [loans, offers, rateHistory] = await Promise.all([
    prisma.loan.findMany({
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
    }),
    prisma.loanOffer.findMany({
      where: { householdId },
      orderBy: { createdAt: "asc" },
    }),
    getBoiRateChanges(),
  ]);

  const offerRows: OfferRow[] = offers.map((offer) => ({
    id: offer.id,
    name: offer.name,
    lender: offer.lender,
    principal: Number(offer.principal),
    termMonths: offer.termMonths,
    rateType: offer.rateType,
    annualRatePct:
      offer.annualRatePct === null ? null : Number(offer.annualRatePct),
    spreadPct: offer.spreadPct === null ? null : Number(offer.spreadPct),
    note: offer.note,
  }));

  const rows: LoanRow[] = loans.map((loan) => {
    const spec = toLoanSpec(loan);
    const monthlyPayment = spec.monthlyPayment;
    const principal = spec.principal;
    const annualRatePct = spec.annualRatePct;
    const computation = computeLoan(
      spec,
      loan.pauses,
      toRepaymentEventSpecs(loan.events),
      asOf,
      rateHistory,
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
      rateType: loan.rateType,
      spreadPct: spec.spreadPct,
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
        currentAnnualRatePct: computation.currentAnnualRatePct,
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

  return (
    <LoansView
      loans={rows}
      offers={offerRows}
      asOf={asOf}
      rateHistory={rateHistory}
    />
  );
}
