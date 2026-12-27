import { describe, it, expect } from "vitest";
import {
  computeLoan,
  expandLoanImpact,
  spitzerMonthlyPayment,
  type LoanSpec,
  type LoanPauseSpec,
  type RepaymentEventSpec,
} from "@/lib/loans";

function fixedLoan(partial: Partial<LoanSpec> = {}): LoanSpec {
  return {
    type: "FIXED",
    status: "ACTIVE",
    startYear: 2026,
    startMonth: 1,
    monthlyPayment: 1000,
    totalPayments: 12,
    principal: null,
    annualRatePct: null,
    rateType: "FIXED",
    spreadPct: null,
    termMonths: null,
    ...partial,
  };
}

function amortizedLoan(partial: Partial<LoanSpec> = {}): LoanSpec {
  return {
    type: "AMORTIZED",
    status: "ACTIVE",
    startYear: 2026,
    startMonth: 1,
    monthlyPayment: null,
    totalPayments: null,
    principal: 100000,
    annualRatePct: 5,
    rateType: "FIXED",
    spreadPct: null,
    termMonths: 60,
    ...partial,
  };
}

function primeLoan(partial: Partial<LoanSpec> = {}): LoanSpec {
  return amortizedLoan({
    annualRatePct: null,
    rateType: "PRIME",
    spreadPct: 0.5,
    ...partial,
  });
}

const asOf = { year: 2026, month: 3 };

describe("spitzerMonthlyPayment", () => {
  it("matches the known fixture 100k @ 5% / 60 months", () => {
    expect(spitzerMonthlyPayment(100000, 5, 60)).toBe(1887.12);
  });

  it("handles zero rate as straight division", () => {
    expect(spitzerMonthlyPayment(12000, 0, 12)).toBe(1000);
  });
});

describe("computeLoan FIXED", () => {
  it("balance is remaining payments times payment", () => {
    const result = computeLoan(fixedLoan(), [], [], asOf);
    expect(result.remainingBalance).toBe(9000);
    expect(result.currentMonthlyPayment).toBe(1000);
    expect(result.totalInterest).toBe(0);
    expect(result.payoffMonth).toEqual({ year: 2026, month: 12 });
    expect(result.schedule).toHaveLength(12);
  });

  it("is paid off after the last payment", () => {
    const result = computeLoan(fixedLoan(), [], [], { year: 2027, month: 1 });
    expect(result.remainingBalance).toBe(0);
    expect(result.derivedStatus).toBe("paidOff");
    expect(result.currentMonthlyPayment).toBe(0);
  });
});

describe("computeLoan AMORTIZED", () => {
  it("amortizes to zero with total interest matching the schedule", () => {
    const result = computeLoan(amortizedLoan(), [], [], asOf);
    expect(result.schedule).toHaveLength(60);
    expect(result.payoffMonth).toEqual({ year: 2030, month: 12 });
    const paid = result.schedule.reduce((sum, e) => sum + e.payment, 0);
    expect(paid).toBeCloseTo(100000 + result.totalInterest, 0);
    expect(result.totalInterest).toBeGreaterThan(13000);
    expect(result.totalInterest).toBeLessThan(13500);
  });

  it("splits principal and interest per payment", () => {
    const result = computeLoan(amortizedLoan(), [], [], asOf);
    const first = result.schedule[0];
    expect(first.interestPart).toBeCloseTo(100000 * (0.05 / 12), 2);
    expect(first.principalPart).toBeCloseTo(first.payment - first.interestPart, 1);
  });
});

describe("pauses", () => {
  const pause: LoanPauseSpec = {
    startYear: 2026,
    startMonth: 4,
    endYear: 2026,
    endMonth: 5,
  };

  it("shifts payoff by exactly the paused months with no interest accrual", () => {
    const base = computeLoan(amortizedLoan(), [], [], asOf);
    const paused = computeLoan(amortizedLoan(), [pause], [], asOf);
    expect(paused.payoffMonth).toEqual({ year: 2031, month: 2 });
    expect(paused.totalInterest).toBe(base.totalInterest);
    const pausedEntries = paused.schedule.filter((e) => e.paused);
    expect(pausedEntries).toHaveLength(2);
    expect(pausedEntries.every((e) => e.payment === 0 && e.interestPart === 0)).toBe(true);
  });

  it("derives paused status during the pause", () => {
    const result = computeLoan(amortizedLoan(), [pause], [], {
      year: 2026,
      month: 4,
    });
    expect(result.derivedStatus).toBe("paused");
    expect(result.currentMonthlyPayment).toBe(0);
  });

  it("open-ended pause yields no payoff month and zero impact after start", () => {
    const openPause: LoanPauseSpec = {
      startYear: 2026,
      startMonth: 4,
      endYear: null,
      endMonth: null,
    };
    const result = computeLoan(fixedLoan(), [openPause], [], asOf);
    expect(result.payoffMonth).toBeNull();
    const months = Array.from({ length: 6 }, (_, i) => ({
      year: 2026,
      month: 4 + i,
    }));
    expect(expandLoanImpact(result.schedule, months)).toEqual([
      0, 0, 0, 0, 0, 0,
    ]);
  });
});

describe("repayment events", () => {
  it("SHORTEN_TERM keeps the payment and ends earlier", () => {
    const event: RepaymentEventSpec = {
      year: 2026,
      month: 6,
      amount: 20000,
      strategy: "SHORTEN_TERM",
      newRemainingPayments: null,
    };
    const base = computeLoan(amortizedLoan(), [], [], asOf);
    const result = computeLoan(amortizedLoan(), [], [event], asOf);
    const after = result.schedule.find((e) => e.month === 7 && e.year === 2026);
    expect(after?.payment).toBe(1887.12);
    expect(result.schedule.length).toBeLessThan(base.schedule.length);
    const eventEntry = result.schedule.find(
      (e) => e.year === 2026 && e.month === 6,
    );
    expect(eventEntry?.extraPayment).toBe(20000);
  });

  it("REDUCE_PAYMENT keeps the payoff month and lowers the payment", () => {
    const event: RepaymentEventSpec = {
      year: 2026,
      month: 6,
      amount: 20000,
      strategy: "REDUCE_PAYMENT",
      newRemainingPayments: null,
    };
    const base = computeLoan(amortizedLoan(), [], [], asOf);
    const result = computeLoan(amortizedLoan(), [], [event], asOf);
    expect(result.payoffMonth).toEqual(base.payoffMonth);
    const after = result.schedule.find((e) => e.month === 7 && e.year === 2026);
    expect(after && after.payment).toBeLessThan(1887.12);
  });

  it("REDUCE_PAYMENT with a future pause still lands on the shifted payoff", () => {
    const pause: LoanPauseSpec = {
      startYear: 2027,
      startMonth: 1,
      endYear: 2027,
      endMonth: 2,
    };
    const event: RepaymentEventSpec = {
      year: 2026,
      month: 6,
      amount: 20000,
      strategy: "REDUCE_PAYMENT",
      newRemainingPayments: null,
    };
    const base = computeLoan(amortizedLoan(), [pause], [], asOf);
    const result = computeLoan(amortizedLoan(), [pause], [event], asOf);
    expect(result.payoffMonth).toEqual(base.payoffMonth);
  });

  it("FIXED lump with explicit newRemainingPayments resets the balance", () => {
    const event: RepaymentEventSpec = {
      year: 2026,
      month: 3,
      amount: 3000,
      strategy: "SHORTEN_TERM",
      newRemainingPayments: 5,
    };
    const result = computeLoan(fixedLoan(), [], [event], asOf);
    expect(result.payoffMonth).toEqual({ year: 2026, month: 8 });
    expect(result.remainingBalance).toBe(5000);
  });

  it("FIXED lump without override shortens via remaining balance", () => {
    const event: RepaymentEventSpec = {
      year: 2026,
      month: 3,
      amount: 3000,
      strategy: "SHORTEN_TERM",
      newRemainingPayments: null,
    };
    const result = computeLoan(fixedLoan(), [], [event], asOf);
    expect(result.payoffMonth).toEqual({ year: 2026, month: 9 });
    expect(result.remainingBalance).toBe(6000);
  });

  it("FIXED REDUCE_PAYMENT keeps the payment count and lowers the payment", () => {
    const event: RepaymentEventSpec = {
      year: 2026,
      month: 3,
      amount: 3000,
      strategy: "REDUCE_PAYMENT",
      newRemainingPayments: null,
    };
    const result = computeLoan(fixedLoan(), [], [event], asOf);
    expect(result.payoffMonth).toEqual({ year: 2026, month: 12 });
    const after = result.schedule.find((e) => e.month === 4 && e.year === 2026);
    expect(after?.payment).toBeCloseTo(666.67, 2);
  });
});

describe("expandLoanImpact", () => {
  it("aligns payments to the months array including extras", () => {
    const event: RepaymentEventSpec = {
      year: 2026,
      month: 2,
      amount: 500,
      strategy: "SHORTEN_TERM",
      newRemainingPayments: null,
    };
    const result = computeLoan(fixedLoan(), [], [event], asOf);
    const months = [
      { year: 2025, month: 12 },
      { year: 2026, month: 1 },
      { year: 2026, month: 2 },
    ];
    expect(expandLoanImpact(result.schedule, months)).toEqual([
      0, 1000, 1500,
    ]);
  });
});

describe("derived status", () => {
  it("respects stored CLOSED and PAID_OFF", () => {
    expect(
      computeLoan(fixedLoan({ status: "CLOSED" }), [], [], asOf).derivedStatus,
    ).toBe("closed");
    expect(
      computeLoan(fixedLoan({ status: "PAID_OFF" }), [], [], asOf)
        .derivedStatus,
    ).toBe("paidOff");
  });

  it("is active before the start month", () => {
    const result = computeLoan(
      fixedLoan({ startYear: 2027, startMonth: 1 }),
      [],
      [],
      asOf,
    );
    expect(result.derivedStatus).toBe("active");
    expect(result.currentMonthlyPayment).toBe(0);
    expect(result.remainingBalance).toBe(12000);
  });
});

describe("computeLoan PRIME", () => {
  const history = [{ year: 2026, month: 1, boiRatePct: 3 }];

  it("uses prime margin plus spread with no history", () => {
    const result = computeLoan(primeLoan(), [], [], asOf);
    expect(result.currentAnnualRatePct).toBe(2);
    expect(result.currentMonthlyPayment).toBe(
      spitzerMonthlyPayment(100000, 2, 60),
    );
  });

  it("starts at spitzer payment for the start-month rate", () => {
    const result = computeLoan(primeLoan(), [], [], asOf, history);
    expect(result.currentAnnualRatePct).toBe(5);
    expect(result.currentMonthlyPayment).toBe(
      spitzerMonthlyPayment(100000, 5, 60),
    );
    expect(result.schedule).toHaveLength(60);
    expect(result.payoffMonth).toEqual({ year: 2030, month: 12 });
  });

  it("matches the fixed-rate schedule when the rate never changes", () => {
    const prime = computeLoan(primeLoan(), [], [], asOf, history);
    const fixed = computeLoan(amortizedLoan(), [], [], asOf);
    expect(prime.schedule).toEqual(fixed.schedule);
    expect(prime.totalInterest).toBe(fixed.totalInterest);
  });

  it("keeps the payoff month and steps the payment on a rate change", () => {
    const changed = [
      ...history,
      { year: 2027, month: 1, boiRatePct: 4 },
    ];
    const result = computeLoan(primeLoan(), [], [], asOf, changed);
    const fixed = computeLoan(amortizedLoan(), [], [], asOf);
    expect(result.payoffMonth).toEqual(fixed.payoffMonth);
    expect(result.schedule.slice(0, 12)).toEqual(fixed.schedule.slice(0, 12));
    const before = result.schedule[11].payment;
    const after = result.schedule[12].payment;
    expect(after).toBeGreaterThan(before);
    expect(result.totalInterest).toBeGreaterThan(fixed.totalInterest);
    const lastEntry = result.schedule[result.schedule.length - 1];
    expect(lastEntry.balanceAfter).toBe(0);
  });

  it("uses the latest known rate past the end of history", () => {
    const early = [{ year: 2020, month: 1, boiRatePct: 3 }];
    const result = computeLoan(primeLoan(), [], [], asOf, early);
    expect(result.currentAnnualRatePct).toBe(5);
    expect(result.currentMonthlyPayment).toBe(
      spitzerMonthlyPayment(100000, 5, 60),
    );
  });

  it("supports a negative spread", () => {
    const result = computeLoan(
      primeLoan({ spreadPct: -0.4 }),
      [],
      [],
      asOf,
      history,
    );
    expect(result.currentAnnualRatePct).toBe(4.1);
  });

  it("clamps a deeply negative spread to a zero rate", () => {
    const result = computeLoan(
      primeLoan({ spreadPct: -10 }),
      [],
      [],
      asOf,
      history,
    );
    expect(result.currentAnnualRatePct).toBe(0);
    expect(result.currentMonthlyPayment).toBeCloseTo(100000 / 60, 1);
    expect(result.payoffMonth).not.toBeNull();
    expect(result.totalInterest).toBe(0);
  });

  it("composes a rate change with a pause", () => {
    const changed = [
      ...history,
      { year: 2026, month: 7, boiRatePct: 4 },
    ];
    const pause: LoanPauseSpec = {
      startYear: 2026,
      startMonth: 6,
      endYear: 2026,
      endMonth: 8,
    };
    const result = computeLoan(primeLoan(), [pause], [], asOf, changed);
    const pausedEntries = result.schedule.filter((entry) => entry.paused);
    expect(pausedEntries).toHaveLength(3);
    expect(pausedEntries.every((entry) => entry.payment === 0)).toBe(true);
    const septemberEntry = result.schedule.find(
      (entry) => entry.year === 2026 && entry.month === 9,
    );
    const mayEntry = result.schedule.find(
      (entry) => entry.year === 2026 && entry.month === 5,
    );
    expect(septemberEntry!.payment).toBeGreaterThan(mayEntry!.payment);
    const lastEntry = result.schedule[result.schedule.length - 1];
    expect(lastEntry.balanceAfter).toBe(0);
  });

  it("recomputes repayment events at the month's actual rate", () => {
    const changed = [
      ...history,
      { year: 2026, month: 6, boiRatePct: 4 },
    ];
    const event: RepaymentEventSpec = {
      year: 2026,
      month: 6,
      amount: 20000,
      strategy: "REDUCE_PAYMENT",
      newRemainingPayments: null,
    };
    const result = computeLoan(primeLoan(), [], [event], asOf, changed);
    expect(result.payoffMonth).toEqual({ year: 2030, month: 12 });
    const julyEntry = result.schedule.find(
      (entry) => entry.year === 2026 && entry.month === 7,
    );
    const mayEntry = result.schedule.find(
      (entry) => entry.year === 2026 && entry.month === 5,
    );
    expect(julyEntry!.payment).toBeLessThan(mayEntry!.payment);
    const lastEntry = result.schedule[result.schedule.length - 1];
    expect(lastEntry.balanceAfter).toBe(0);
  });
});
