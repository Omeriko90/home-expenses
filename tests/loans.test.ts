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
    termMonths: 60,
    ...partial,
  };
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
