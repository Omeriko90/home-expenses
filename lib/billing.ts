export const DEBIT_DAYS = [1, 2, 10, 15] as const;
export type DebitDay = (typeof DEBIT_DAYS)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The billing month a date belongs to, named for the month the cycle starts
 * in: with debitDay 10, Nov 10 – Dec 9 is "November". debitDay 1 = calendar.
 */
export function billingPeriod(
  date: Date,
  debitDay: number,
): { year: number; month: number } {
  const shifted = new Date(date.getTime() - (debitDay - 1) * DAY_MS);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1 };
}

export function currentBillingMonth(debitDay: number): {
  year: number;
  month: number;
} {
  return billingPeriod(new Date(), debitDay);
}

/** Inclusive date range of a billing month's cycle. */
export function billingCycleRange(
  year: number,
  month: number,
  debitDay: number,
): { start: Date; end: Date } {
  const start = new Date(Date.UTC(year, month - 1, debitDay));
  const end = new Date(Date.UTC(year, month, debitDay) - DAY_MS);
  return { start, end };
}
