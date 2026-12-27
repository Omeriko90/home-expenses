import { z } from "zod";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import {
  yearSchema,
  monthSchema,
  monthYearSchema,
  monthIndex,
} from "@/lib/schemas/common";

export const LoanTypes = {
  Fixed: "FIXED",
  Amortized: "AMORTIZED",
} as const;
export type LoanTypeValue = (typeof LoanTypes)[keyof typeof LoanTypes];

export const LoanStatuses = {
  Active: "ACTIVE",
  PaidOff: "PAID_OFF",
  Closed: "CLOSED",
} as const;
export type LoanStatusValue = (typeof LoanStatuses)[keyof typeof LoanStatuses];

export const RepaymentStrategies = {
  ShortenTerm: "SHORTEN_TERM",
  ReducePayment: "REDUCE_PAYMENT",
} as const;
export type RepaymentStrategyValue =
  (typeof RepaymentStrategies)[keyof typeof RepaymentStrategies];

export const LoanRateTypes = {
  Fixed: "FIXED",
  Prime: "PRIME",
} as const;
export type LoanRateTypeValue =
  (typeof LoanRateTypes)[keyof typeof LoanRateTypes];

export const MatchTypes = {
  Exact: "EXACT",
  Contains: "CONTAINS",
} as const;
export type MatchTypeValue = (typeof MatchTypes)[keyof typeof MatchTypes];

export const LoanTermSelections = {
  Count: "count",
  EndDate: "endDate",
} as const;
export type LoanTermSelection =
  (typeof LoanTermSelections)[keyof typeof LoanTermSelections];

const loanTypeSchema = z.enum([LoanTypes.Fixed, LoanTypes.Amortized]);
const loanStatusSchema = z.enum([
  LoanStatuses.Active,
  LoanStatuses.PaidOff,
  LoanStatuses.Closed,
]);
const strategySchema = z.enum([
  RepaymentStrategies.ShortenTerm,
  RepaymentStrategies.ReducePayment,
]);
const matchTypeSchema = z.enum([MatchTypes.Exact, MatchTypes.Contains]);
const loanRateTypeSchema = z.enum([LoanRateTypes.Fixed, LoanRateTypes.Prime]);

export const loanSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    lender: z.string().trim().max(200).optional().nullable(),
    type: loanTypeSchema,
    status: loanStatusSchema.optional(),
    startYear: yearSchema,
    startMonth: monthSchema,
    monthlyPayment: z.number().positive().optional().nullable(),
    totalPayments: z.number().int().min(1).max(1200).optional().nullable(),
    principal: z.number().positive().optional().nullable(),
    annualRatePct: z.number().min(0).max(100).optional().nullable(),
    rateType: loanRateTypeSchema.optional(),
    spreadPct: z.number().min(-10).max(10).optional().nullable(),
    termMonths: z.number().int().min(1).max(1200).optional().nullable(),
    matchPattern: z.string().trim().min(1).max(200).optional().nullable(),
    matchType: matchTypeSchema.optional().nullable(),
    matchAmount: z.number().positive().optional().nullable(),
    note: z.string().max(500).optional().nullable(),
  })
  .superRefine((input, ctx) => {
    if (input.type === LoanTypes.Fixed) {
      if (input.monthlyPayment == null) {
        ctx.addIssue({
          code: "custom",
          path: ["monthlyPayment"],
          message: "monthly payment required",
        });
      }
      if (input.totalPayments == null) {
        ctx.addIssue({
          code: "custom",
          path: ["totalPayments"],
          message: "total payments required",
        });
      }
    } else {
      if (input.principal == null) {
        ctx.addIssue({
          code: "custom",
          path: ["principal"],
          message: "principal required",
        });
      }
      if (input.rateType === LoanRateTypes.Prime) {
        if (input.spreadPct == null) {
          ctx.addIssue({
            code: "custom",
            path: ["spreadPct"],
            message: "spread required",
          });
        }
      } else if (input.annualRatePct == null) {
        ctx.addIssue({
          code: "custom",
          path: ["annualRatePct"],
          message: "rate required",
        });
      }
      if (input.termMonths == null) {
        ctx.addIssue({
          code: "custom",
          path: ["termMonths"],
          message: "term required",
        });
      }
    }
    if ((input.matchPattern == null) !== (input.matchType == null)) {
      ctx.addIssue({
        code: "custom",
        path: ["matchPattern"],
        message: "match rule incomplete",
      });
    }
    if (input.matchAmount != null && input.matchPattern == null) {
      ctx.addIssue({
        code: "custom",
        path: ["matchAmount"],
        message: "match rule incomplete",
      });
    }
  });

export type LoanInput = z.infer<typeof loanSchema>;

export const loanOfferSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    lender: z.string().trim().max(200).optional().nullable(),
    principal: z.number().positive(),
    termMonths: z.number().int().min(1).max(1200),
    rateType: loanRateTypeSchema,
    annualRatePct: z.number().min(0).max(100).optional().nullable(),
    spreadPct: z.number().min(-10).max(10).optional().nullable(),
    note: z.string().max(500).optional().nullable(),
  })
  .superRefine((input, ctx) => {
    if (input.rateType === LoanRateTypes.Prime) {
      if (input.spreadPct == null) {
        ctx.addIssue({
          code: "custom",
          path: ["spreadPct"],
          message: "spread required",
        });
      }
    } else if (input.annualRatePct == null) {
      ctx.addIssue({
        code: "custom",
        path: ["annualRatePct"],
        message: "rate required",
      });
    }
  });

export type LoanOfferInput = z.infer<typeof loanOfferSchema>;

export function createLoanOfferFormSchema(t?: Dictionary) {
  return z
    .object({
      name: z.string().trim().min(1, t?.errors.required).max(200),
      lender: z.string().trim().max(200),
      principal: z.number().positive(t?.errors.amountPositive).optional(),
      termMonths: z.number().int().min(1).max(1200).optional(),
      rateType: loanRateTypeSchema,
      annualRatePct: z.number().min(0).max(100).optional(),
      spreadPct: z.number().min(-10).max(10).optional(),
      note: z.string().max(500),
    })
    .superRefine((v, ctx) => {
      const required = t?.errors.required ?? "Required";
      if (v.principal == null) {
        ctx.addIssue({ code: "custom", path: ["principal"], message: required });
      }
      if (v.termMonths == null) {
        ctx.addIssue({ code: "custom", path: ["termMonths"], message: required });
      }
      if (v.rateType === LoanRateTypes.Prime) {
        if (v.spreadPct == null) {
          ctx.addIssue({
            code: "custom",
            path: ["spreadPct"],
            message: required,
          });
        }
      } else if (v.annualRatePct == null) {
        ctx.addIssue({
          code: "custom",
          path: ["annualRatePct"],
          message: required,
        });
      }
    });
}

export type LoanOfferFormValues = z.infer<
  ReturnType<typeof createLoanOfferFormSchema>
>;

export const loanPauseSchema = z
  .object({
    startYear: yearSchema,
    startMonth: monthSchema,
    endYear: yearSchema.optional().nullable(),
    endMonth: monthSchema.optional().nullable(),
  })
  .superRefine((input, ctx) => {
    if ((input.endYear == null) !== (input.endMonth == null)) {
      ctx.addIssue({
        code: "custom",
        path: ["endMonth"],
        message: "end incomplete",
      });
    }
    if (
      input.endYear != null &&
      input.endMonth != null &&
      input.endYear * 12 + input.endMonth <
        input.startYear * 12 + input.startMonth
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["endMonth"],
        message: "end before start",
      });
    }
  });

export type LoanPauseInput = z.infer<typeof loanPauseSchema>;

export const repaymentEventSchema = z.object({
  year: yearSchema,
  month: monthSchema,
  amount: z.number().positive(),
  strategy: strategySchema,
  newRemainingPayments: z.number().int().min(1).max(1200).optional().nullable(),
  note: z.string().max(500).optional().nullable(),
});

export type RepaymentEventInput = z.infer<typeof repaymentEventSchema>;

export function createLoanFormSchema(t?: Dictionary) {
  return z
    .object({
      name: z.string().trim().min(1, t?.errors.required).max(200),
      lender: z.string().trim().max(200),
      type: loanTypeSchema,
      start: monthYearSchema,
      termSelection: z.enum([
        LoanTermSelections.Count,
        LoanTermSelections.EndDate,
      ]),
      monthlyPayment: z.number().positive(t?.errors.amountPositive).optional(),
      totalPayments: z.number().int().min(1).max(1200).optional(),
      end: monthYearSchema,
      principal: z.number().positive(t?.errors.amountPositive).optional(),
      rateType: loanRateTypeSchema,
      annualRatePct: z.number().min(0).max(100).optional(),
      spreadPct: z.number().min(-10).max(10).optional(),
      termMonths: z.number().int().min(1).max(1200).optional(),
      matchEnabled: z.boolean(),
      matchPattern: z.string().trim().max(200),
      matchType: matchTypeSchema,
      matchAmount: z.number().positive().optional(),
      note: z.string().max(500),
    })
    .superRefine((v, ctx) => {
      const required = t?.errors.required ?? "Required";
      if (v.type === LoanTypes.Fixed) {
        if (v.monthlyPayment == null) {
          ctx.addIssue({
            code: "custom",
            path: ["monthlyPayment"],
            message: required,
          });
        }
        if (
          v.termSelection === LoanTermSelections.Count &&
          v.totalPayments == null
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["totalPayments"],
            message: required,
          });
        }
        if (
          v.termSelection === LoanTermSelections.EndDate &&
          monthIndex(v.end) < monthIndex(v.start)
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["end"],
            message: t?.errors.endBeforeStart ?? "End before start",
          });
        }
      } else {
        if (v.principal == null) {
          ctx.addIssue({ code: "custom", path: ["principal"], message: required });
        }
        if (v.rateType === LoanRateTypes.Prime) {
          if (v.spreadPct == null) {
            ctx.addIssue({
              code: "custom",
              path: ["spreadPct"],
              message: required,
            });
          }
        } else if (v.annualRatePct == null) {
          ctx.addIssue({
            code: "custom",
            path: ["annualRatePct"],
            message: required,
          });
        }
        if (v.termMonths == null) {
          ctx.addIssue({
            code: "custom",
            path: ["termMonths"],
            message: required,
          });
        }
      }
      if (v.matchEnabled && v.matchPattern.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["matchPattern"],
          message: required,
        });
      }
    });
}

export type LoanFormValues = z.infer<ReturnType<typeof createLoanFormSchema>>;

export function createLoanPauseFormSchema(t?: Dictionary) {
  return z
    .object({
      start: monthYearSchema,
      openEnded: z.boolean(),
      end: monthYearSchema,
    })
    .superRefine((v, ctx) => {
      if (!v.openEnded && monthIndex(v.end) < monthIndex(v.start)) {
        ctx.addIssue({
          code: "custom",
          path: ["end"],
          message: t?.errors.endBeforeStart ?? "End before start",
        });
      }
    });
}

export type LoanPauseFormValues = z.infer<
  ReturnType<typeof createLoanPauseFormSchema>
>;

export function createRepaymentFormSchema(
  t?: Dictionary,
  loanStart?: { year: number; month: number },
) {
  return z
    .object({
      date: monthYearSchema,
      amount: z
        .number(t?.errors.amountRequired)
        .positive(t?.errors.amountPositive),
      strategy: strategySchema,
      newRemainingPayments: z.number().int().min(1).max(1200).optional(),
      note: z.string().max(500),
    })
    .superRefine((v, ctx) => {
      if (loanStart && monthIndex(v.date) < monthIndex(loanStart)) {
        ctx.addIssue({
          code: "custom",
          path: ["date"],
          message: t?.errors.beforeLoanStart ?? "Before loan start",
        });
      }
    });
}

export type RepaymentFormValues = z.infer<
  ReturnType<typeof createRepaymentFormSchema>
>;
