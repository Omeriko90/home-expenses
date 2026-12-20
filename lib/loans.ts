import type { LoanStatus, LoanType, RepaymentStrategy } from "@prisma/client";

export type MonthKey = { year: number; month: number };

export type LoanSpec = {
  type: LoanType;
  status: LoanStatus;
  startYear: number;
  startMonth: number;
  monthlyPayment: number | null;
  totalPayments: number | null;
  principal: number | null;
  annualRatePct: number | null;
  termMonths: number | null;
};

export type LoanPauseSpec = {
  startYear: number;
  startMonth: number;
  endYear: number | null;
  endMonth: number | null;
};

export type RepaymentEventSpec = {
  year: number;
  month: number;
  amount: number;
  strategy: RepaymentStrategy;
  newRemainingPayments: number | null;
};

export type ScheduleEntry = {
  year: number;
  month: number;
  payment: number;
  principalPart: number;
  interestPart: number;
  extraPayment: number;
  balanceAfter: number;
  paused: boolean;
};

export type DerivedLoanStatus = "active" | "paused" | "paidOff" | "closed";

export type LoanComputation = {
  schedule: ScheduleEntry[];
  currentMonthlyPayment: number;
  remainingBalance: number;
  payoffMonth: MonthKey | null;
  totalInterest: number;
  derivedStatus: DerivedLoanStatus;
};

const MAX_SCHEDULE_MONTHS = 1200;
const OPEN_PAUSE_HORIZON_MONTHS = 60;
const EPSILON = 0.005;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function toIndex(year: number, month: number): number {
  return year * 12 + (month - 1);
}

function fromIndex(index: number): MonthKey {
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

function exactSpitzerPayment(
  principal: number,
  annualRatePct: number,
  termMonths: number,
): number {
  const rate = annualRatePct / 100 / 12;
  if (rate === 0) return principal / termMonths;
  return (principal * rate) / (1 - Math.pow(1 + rate, -termMonths));
}

export function spitzerMonthlyPayment(
  principal: number,
  annualRatePct: number,
  termMonths: number,
): number {
  return round2(exactSpitzerPayment(principal, annualRatePct, termMonths));
}

function remainingTermMonths(
  balance: number,
  payment: number,
  monthlyRate: number,
): number {
  if (monthlyRate === 0) return Math.ceil(balance / payment - 1e-9);
  const ratio = 1 - (monthlyRate * balance) / payment;
  if (ratio <= 0) return Math.ceil(balance / payment - 1e-9);
  return Math.ceil(-Math.log(ratio) / Math.log(1 + monthlyRate) - 1e-9);
}

export function computeLoan(
  loan: LoanSpec,
  pauses: LoanPauseSpec[],
  events: RepaymentEventSpec[],
  asOf: MonthKey,
): LoanComputation {
  const startIndex = toIndex(loan.startYear, loan.startMonth);
  const asOfIndex = toIndex(asOf.year, asOf.month);
  const monthlyRate =
    loan.type === "AMORTIZED" ? (loan.annualRatePct ?? 0) / 100 / 12 : 0;
  let payment =
    loan.type === "FIXED"
      ? (loan.monthlyPayment ?? 0)
      : exactSpitzerPayment(
          loan.principal ?? 0,
          loan.annualRatePct ?? 0,
          loan.termMonths ?? 1,
        );
  const initialBalance =
    loan.type === "FIXED"
      ? round2((loan.monthlyPayment ?? 0) * (loan.totalPayments ?? 0))
      : (loan.principal ?? 0);
  let balance = initialBalance;

  const pauseRanges = pauses.map((pause) => ({
    start: toIndex(pause.startYear, pause.startMonth),
    end:
      pause.endYear != null && pause.endMonth != null
        ? toIndex(pause.endYear, pause.endMonth)
        : null,
  }));
  const isPaused = (index: number) =>
    pauseRanges.some(
      (range) =>
        index >= range.start && (range.end === null || index <= range.end),
    );
  const isOpenPaused = (index: number) =>
    pauseRanges.some((range) => range.end === null && index >= range.start);

  const eventsByIndex = new Map<number, RepaymentEventSpec[]>();
  for (const event of events) {
    const key = toIndex(event.year, event.month);
    const bucket = eventsByIndex.get(key);
    if (bucket) bucket.push(event);
    else eventsByIndex.set(key, [event]);
  }

  const schedule: ScheduleEntry[] = [];
  let totalInterest = 0;
  let index = startIndex;

  while (balance > EPSILON && index < startIndex + MAX_SCHEDULE_MONTHS) {
    if (isOpenPaused(index) && index > asOfIndex + OPEN_PAUSE_HORIZON_MONTHS) {
      break;
    }
    const paused = isPaused(index);
    let pay = 0;
    let principalPart = 0;
    let interestPart = 0;
    if (!paused) {
      if (loan.type === "FIXED") {
        pay = Math.min(payment, round2(balance));
        principalPart = pay;
        balance = round2(balance - pay);
      } else {
        interestPart = balance * monthlyRate;
        if (balance + interestPart <= payment + EPSILON) {
          principalPart = balance;
          pay = balance + interestPart;
          balance = 0;
        } else {
          pay = payment;
          principalPart = payment - interestPart;
          balance -= principalPart;
        }
        totalInterest += interestPart;
      }
    }
    let extraPayment = 0;
    for (const event of eventsByIndex.get(index) ?? []) {
      if (balance <= EPSILON) break;
      const balanceBefore = balance;
      const applied = Math.min(event.amount, round2(balance));
      balance -= applied;
      extraPayment += applied;
      if (balance <= EPSILON) {
        balance = 0;
        break;
      }
      if (event.strategy === "SHORTEN_TERM") {
        if (loan.type === "FIXED" && event.newRemainingPayments != null) {
          balance = round2(event.newRemainingPayments * payment);
        }
      } else if (loan.type === "FIXED") {
        const remaining = Math.ceil(balanceBefore / payment - 1e-9);
        payment = round2(balance / remaining);
      } else {
        const remaining = remainingTermMonths(
          balanceBefore,
          payment,
          monthlyRate,
        );
        payment = exactSpitzerPayment(
          balance,
          loan.annualRatePct ?? 0,
          remaining,
        );
      }
    }
    const monthKey = fromIndex(index);
    schedule.push({
      year: monthKey.year,
      month: monthKey.month,
      payment: round2(pay),
      principalPart: round2(principalPart),
      interestPart: round2(interestPart),
      extraPayment: round2(extraPayment),
      balanceAfter: round2(balance),
      paused,
    });
    index += 1;
  }

  const lastEntry = schedule[schedule.length - 1];
  const payoffMonth =
    balance <= EPSILON && lastEntry
      ? { year: lastEntry.year, month: lastEntry.month }
      : null;

  let remainingBalance = initialBalance;
  for (const entry of schedule) {
    if (toIndex(entry.year, entry.month) > asOfIndex) break;
    remainingBalance = entry.balanceAfter;
  }

  const asOfEntry = schedule.find(
    (entry) => toIndex(entry.year, entry.month) === asOfIndex,
  );
  const currentMonthlyPayment = asOfEntry ? asOfEntry.payment : 0;

  const payoffIndex = payoffMonth
    ? toIndex(payoffMonth.year, payoffMonth.month)
    : null;
  let derivedStatus: DerivedLoanStatus;
  if (loan.status === "CLOSED") {
    derivedStatus = "closed";
  } else if (
    loan.status === "PAID_OFF" ||
    initialBalance <= EPSILON ||
    (payoffIndex !== null && payoffIndex <= asOfIndex)
  ) {
    derivedStatus = "paidOff";
  } else if (asOfIndex >= startIndex && isPaused(asOfIndex)) {
    derivedStatus = "paused";
  } else {
    derivedStatus = "active";
  }

  return {
    schedule,
    currentMonthlyPayment,
    remainingBalance,
    payoffMonth,
    totalInterest: round2(totalInterest),
    derivedStatus,
  };
}

export function expandLoanImpact(
  schedule: ScheduleEntry[],
  months: MonthKey[],
): number[] {
  const byIndex = new Map(
    schedule.map((entry) => [
      toIndex(entry.year, entry.month),
      round2(entry.payment + entry.extraPayment),
    ]),
  );
  return months.map((month) => byIndex.get(toIndex(month.year, month.month)) ?? 0);
}
