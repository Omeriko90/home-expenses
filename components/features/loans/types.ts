import type {
  DerivedLoanStatus,
  MonthKey,
  RateChange,
  ScheduleEntry,
} from "@/lib/loans";
import type {
  LoanRateTypeValue,
  LoanStatusValue,
  LoanTypeValue,
  RepaymentStrategyValue,
} from "@/lib/schemas/loans";
import {
  LoanRateTypes,
  LoanStatuses,
  LoanTypes,
  LoanTermSelections,
  RepaymentStrategies,
} from "@/lib/schemas/loans";

export type {
  DerivedLoanStatus,
  MonthKey,
  RateChange,
  ScheduleEntry,
  LoanRateTypeValue,
  LoanStatusValue,
  LoanTypeValue,
  RepaymentStrategyValue,
};
export {
  LoanRateTypes,
  LoanStatuses,
  LoanTypes,
  LoanTermSelections,
  RepaymentStrategies,
};

export const SCHEDULE_HORIZON_ENTRIES = 60;
export const TIMELINE_MONTHS = 36;

export type LoanMatchType = "EXACT" | "CONTAINS";

export type PauseRow = {
  id: string;
  startYear: number;
  startMonth: number;
  endYear: number | null;
  endMonth: number | null;
};

export type RepaymentRow = {
  id: string;
  year: number;
  month: number;
  amount: number;
  strategy: RepaymentStrategyValue;
  newRemainingPayments: number | null;
  note: string | null;
};

export type LinkedTransaction = {
  id: string;
  date: string;
  businessName: string;
  amount: number;
};

export type LoanComputed = {
  currentMonthlyPayment: number;
  remainingBalance: number;
  payoffMonth: MonthKey | null;
  totalInterest: number;
  currentAnnualRatePct: number | null;
  derivedStatus: DerivedLoanStatus;
  progress: number;
  schedule: ScheduleEntry[];
};

export type LoanRow = {
  id: string;
  name: string;
  lender: string | null;
  type: LoanTypeValue;
  status: LoanStatusValue;
  startYear: number;
  startMonth: number;
  monthlyPayment: number | null;
  totalPayments: number | null;
  principal: number | null;
  annualRatePct: number | null;
  rateType: LoanRateTypeValue;
  spreadPct: number | null;
  termMonths: number | null;
  matchPattern: string | null;
  matchType: LoanMatchType | null;
  matchAmount: number | null;
  note: string | null;
  pauses: PauseRow[];
  events: RepaymentRow[];
  computed: LoanComputed;
  linkedTransactions: LinkedTransaction[];
};

export type OfferRow = {
  id: string;
  name: string;
  lender: string | null;
  principal: number;
  termMonths: number;
  rateType: LoanRateTypeValue;
  annualRatePct: number | null;
  spreadPct: number | null;
  note: string | null;
};

export function formatMonthKey(year: number, month: number): string {
  return `${String(month).padStart(2, "0")}/${String(year % 100).padStart(2, "0")}`;
}
