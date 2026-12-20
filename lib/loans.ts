import type { LoanStatus, LoanType, RepaymentStrategy } from "@prisma/client";
import {
  LoanStatuses,
  LoanTypes,
  RepaymentStrategies,
} from "@/lib/schemas/loans";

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

type DecimalLike = number | string | { toString(): string };

type LoanRecord = {
  type: LoanType;
  status: LoanStatus;
  startYear: number;
  startMonth: number;
  monthlyPayment: DecimalLike | null;
  totalPayments: number | null;
  principal: DecimalLike | null;
  annualRatePct: DecimalLike | null;
  termMonths: number | null;
};

type RepaymentEventRecord = {
  year: number;
  month: number;
  amount: DecimalLike;
  strategy: RepaymentStrategy;
  newRemainingPayments: number | null;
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

export function toLoanSpec(loan: LoanRecord): LoanSpec {
  return {
    type: loan.type,
    status: loan.status,
    startYear: loan.startYear,
    startMonth: loan.startMonth,
    monthlyPayment:
      loan.monthlyPayment === null ? null : Number(loan.monthlyPayment),
    totalPayments: loan.totalPayments,
    principal: loan.principal === null ? null : Number(loan.principal),
    annualRatePct:
      loan.annualRatePct === null ? null : Number(loan.annualRatePct),
    termMonths: loan.termMonths,
  };
}

export function toRepaymentEventSpecs(
  events: RepaymentEventRecord[],
): RepaymentEventSpec[] {
  return events.map((event) => ({
    year: event.year,
    month: event.month,
    amount: Number(event.amount),
    strategy: event.strategy,
    newRemainingPayments: event.newRemainingPayments,
  }));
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

function initialMonthlyPayment(loan: LoanSpec): number {
  if (loan.type === LoanTypes.Fixed) return loan.monthlyPayment ?? 0;
  return exactSpitzerPayment(
    loan.principal ?? 0,
    loan.annualRatePct ?? 0,
    loan.termMonths ?? 1,
  );
}

function initialLoanBalance(loan: LoanSpec): number {
  if (loan.type === LoanTypes.Fixed)
    return round2((loan.monthlyPayment ?? 0) * (loan.totalPayments ?? 0));
  return loan.principal ?? 0;
}

type PauseLookup = {
  isPaused: (index: number) => boolean;
  isOpenEndedPauseAt: (index: number) => boolean;
};

function buildPauseLookup(pauses: LoanPauseSpec[]): PauseLookup {
  const ranges = pauses.map((pause) => ({
    start: toIndex(pause.startYear, pause.startMonth),
    end:
      pause.endYear != null && pause.endMonth != null
        ? toIndex(pause.endYear, pause.endMonth)
        : null,
  }));
  return {
    isPaused: (index) =>
      ranges.some(
        (range) =>
          index >= range.start && (range.end === null || index <= range.end),
      ),
    isOpenEndedPauseAt: (index) =>
      ranges.some((range) => range.end === null && index >= range.start),
  };
}

function groupEventsByMonth(
  events: RepaymentEventSpec[],
): Map<number, RepaymentEventSpec[]> {
  const byIndex = new Map<number, RepaymentEventSpec[]>();
  for (const event of events) {
    const key = toIndex(event.year, event.month);
    const bucket = byIndex.get(key);
    if (bucket) bucket.push(event);
    else byIndex.set(key, [event]);
  }
  return byIndex;
}

type WalkState = {
  balance: number;
  payment: number;
  totalInterest: number;
};

type MonthPayment = {
  pay: number;
  principalPart: number;
  interestPart: number;
};

function applyScheduledPayment(
  loan: LoanSpec,
  state: WalkState,
  monthlyRate: number,
): MonthPayment {
  if (loan.type === LoanTypes.Fixed) {
    const pay = Math.min(state.payment, round2(state.balance));
    state.balance = round2(state.balance - pay);
    return { pay, principalPart: pay, interestPart: 0 };
  }
  const interestPart = state.balance * monthlyRate;
  state.totalInterest += interestPart;
  if (state.balance + interestPart <= state.payment + EPSILON) {
    const pay = state.balance + interestPart;
    const principalPart = state.balance;
    state.balance = 0;
    return { pay, principalPart, interestPart };
  }
  const principalPart = state.payment - interestPart;
  state.balance -= principalPart;
  return { pay: state.payment, principalPart, interestPart };
}

function applyRepaymentEvents(
  loan: LoanSpec,
  state: WalkState,
  monthlyRate: number,
  monthEvents: RepaymentEventSpec[],
): number {
  let extraPayment = 0;
  for (const event of monthEvents) {
    if (state.balance <= EPSILON) break;
    const balanceBefore = state.balance;
    const applied = Math.min(event.amount, round2(state.balance));
    state.balance -= applied;
    extraPayment += applied;
    if (state.balance <= EPSILON) {
      state.balance = 0;
      break;
    }
    if (event.strategy === RepaymentStrategies.ShortenTerm) {
      if (loan.type === LoanTypes.Fixed && event.newRemainingPayments != null) {
        state.balance = round2(event.newRemainingPayments * state.payment);
      }
    } else if (loan.type === LoanTypes.Fixed) {
      const remaining = Math.ceil(balanceBefore / state.payment - 1e-9);
      state.payment = round2(state.balance / remaining);
    } else {
      const remaining = remainingTermMonths(
        balanceBefore,
        state.payment,
        monthlyRate,
      );
      state.payment = exactSpitzerPayment(
        state.balance,
        loan.annualRatePct ?? 0,
        remaining,
      );
    }
  }
  return extraPayment;
}

type ScheduleResult = {
  schedule: ScheduleEntry[];
  initialBalance: number;
  finalBalance: number;
  totalInterest: number;
};

function buildSchedule(
  loan: LoanSpec,
  pauseLookup: PauseLookup,
  events: RepaymentEventSpec[],
  asOfIndex: number,
): ScheduleResult {
  const startIndex = toIndex(loan.startYear, loan.startMonth);
  const monthlyRate =
    loan.type === LoanTypes.Amortized
      ? (loan.annualRatePct ?? 0) / 100 / 12
      : 0;
  const eventsByIndex = groupEventsByMonth(events);
  const initialBalance = initialLoanBalance(loan);
  const state: WalkState = {
    balance: initialBalance,
    payment: initialMonthlyPayment(loan),
    totalInterest: 0,
  };
  const schedule: ScheduleEntry[] = [];
  let index = startIndex;

  while (state.balance > EPSILON && index < startIndex + MAX_SCHEDULE_MONTHS) {
    if (
      pauseLookup.isOpenEndedPauseAt(index) &&
      index > asOfIndex + OPEN_PAUSE_HORIZON_MONTHS
    ) {
      break;
    }
    const paused = pauseLookup.isPaused(index);
    const monthPayment = paused
      ? { pay: 0, principalPart: 0, interestPart: 0 }
      : applyScheduledPayment(loan, state, monthlyRate);
    const extraPayment = applyRepaymentEvents(
      loan,
      state,
      monthlyRate,
      eventsByIndex.get(index) ?? [],
    );
    const monthKey = fromIndex(index);
    schedule.push({
      year: monthKey.year,
      month: monthKey.month,
      payment: round2(monthPayment.pay),
      principalPart: round2(monthPayment.principalPart),
      interestPart: round2(monthPayment.interestPart),
      extraPayment: round2(extraPayment),
      balanceAfter: round2(state.balance),
      paused,
    });
    index += 1;
  }

  return {
    schedule,
    initialBalance,
    finalBalance: state.balance,
    totalInterest: state.totalInterest,
  };
}

function deriveLoanStatus(
  loan: LoanSpec,
  asOfIndex: number,
  payoffIndex: number | null,
  initialBalance: number,
  isPaused: (index: number) => boolean,
): DerivedLoanStatus {
  const startIndex = toIndex(loan.startYear, loan.startMonth);
  if (loan.status === LoanStatuses.Closed) return "closed";
  if (
    loan.status === LoanStatuses.PaidOff ||
    initialBalance <= EPSILON ||
    (payoffIndex !== null && payoffIndex <= asOfIndex)
  ) {
    return "paidOff";
  }
  if (asOfIndex >= startIndex && isPaused(asOfIndex)) return "paused";
  return "active";
}

export function computeLoan(
  loan: LoanSpec,
  pauses: LoanPauseSpec[],
  events: RepaymentEventSpec[],
  asOf: MonthKey,
): LoanComputation {
  const asOfIndex = toIndex(asOf.year, asOf.month);
  const pauseLookup = buildPauseLookup(pauses);
  const { schedule, initialBalance, finalBalance, totalInterest } =
    buildSchedule(loan, pauseLookup, events, asOfIndex);

  const lastEntry = schedule[schedule.length - 1];
  const payoffMonth =
    finalBalance <= EPSILON && lastEntry
      ? { year: lastEntry.year, month: lastEntry.month }
      : null;

  let remainingBalance = round2(initialBalance);
  for (const entry of schedule) {
    if (toIndex(entry.year, entry.month) > asOfIndex) break;
    remainingBalance = entry.balanceAfter;
  }

  const asOfEntry = schedule.find(
    (entry) => toIndex(entry.year, entry.month) === asOfIndex,
  );

  return {
    schedule,
    currentMonthlyPayment: asOfEntry ? asOfEntry.payment : 0,
    remainingBalance,
    payoffMonth,
    totalInterest: round2(totalInterest),
    derivedStatus: deriveLoanStatus(
      loan,
      asOfIndex,
      payoffMonth ? toIndex(payoffMonth.year, payoffMonth.month) : null,
      initialBalance,
      pauseLookup.isPaused,
    ),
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
  return months.map(
    (month) => byIndex.get(toIndex(month.year, month.month)) ?? 0,
  );
}
