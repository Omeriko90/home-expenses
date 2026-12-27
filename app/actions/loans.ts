"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { idSchema } from "@/lib/validate";
import { currentBillingMonth } from "@/lib/billing";
import { getDebitDay, getLoansCategoryId } from "@/lib/household";
import {
  computeLoan,
  toLoanSpec,
  toRepaymentEventSpecs,
} from "@/lib/loans";
import { getBoiRateChanges } from "@/lib/boi-rate";
import {
  loanSchema,
  loanOfferSchema,
  loanPauseSchema,
  repaymentEventSchema,
  LoanRateTypes,
  LoanStatuses,
  LoanTypes,
  type LoanInput,
  type LoanOfferInput,
  type LoanPauseInput,
  type RepaymentEventInput,
  type LoanStatusValue,
} from "@/lib/schemas/loans";

function revalidateLoanPages() {
  revalidatePath("/loans");
  revalidatePath("/planning");
  revalidatePath("/transactions");
}

async function assertLoanInHousehold(loanId: string, householdId: string) {
  const loan = await prisma.loan.findFirst({
    where: { id: loanId, householdId },
    select: { id: true, type: true, startYear: true, startMonth: true },
  });
  if (!loan) throw new Error("Loan not found");
  return loan;
}

function assertEventWithinLoan(
  input: RepaymentEventInput,
  loan: { type: string },
) {
  if (loan.type !== LoanTypes.Fixed && input.newRemainingPayments != null)
    throw new Error("Remaining payments override is only for fixed loans");
}

function eventBeforeLoanStart(
  input: RepaymentEventInput,
  loan: { startYear: number; startMonth: number },
) {
  return (
    input.year * 12 + input.month <
    loan.startYear * 12 + loan.startMonth
  );
}

async function syncLoanScheduleStatus(loanId: string, householdId: string) {
  const [loan, debitDay, rateHistory] = await Promise.all([
    prisma.loan.findFirst({
      where: { id: loanId, householdId },
      include: {
        pauses: { orderBy: { createdAt: "asc" } },
        events: { orderBy: { createdAt: "asc" } },
      },
    }),
    getDebitDay(householdId),
    getBoiRateChanges(),
  ]);
  if (!loan || loan.status === LoanStatuses.Closed) return;
  const asOf = currentBillingMonth(debitDay);
  const { payoffMonth } = computeLoan(
    toLoanSpec(loan),
    loan.pauses,
    toRepaymentEventSpecs(loan.events),
    asOf,
    rateHistory,
  );
  const paidOff =
    payoffMonth !== null &&
    payoffMonth.year * 12 + payoffMonth.month <= asOf.year * 12 + asOf.month;
  const target = paidOff ? LoanStatuses.PaidOff : LoanStatuses.Active;
  if (loan.status !== target) {
    await prisma.loan.update({
      where: { id: loanId },
      data: { status: target },
    });
  }
}

function mapInputToLoanData(input: LoanInput) {
  const isFixed = input.type === LoanTypes.Fixed;
  const isPrime = !isFixed && input.rateType === LoanRateTypes.Prime;
  const hasRule = input.matchPattern != null;
  return {
    name: input.name,
    lender: input.lender || null,
    type: input.type,
    startYear: input.startYear,
    startMonth: input.startMonth,
    monthlyPayment: isFixed ? input.monthlyPayment : null,
    totalPayments: isFixed ? input.totalPayments : null,
    principal: isFixed ? null : input.principal,
    annualRatePct: isFixed || isPrime ? null : input.annualRatePct,
    rateType: isPrime ? LoanRateTypes.Prime : LoanRateTypes.Fixed,
    spreadPct: isPrime ? input.spreadPct : null,
    termMonths: isFixed ? null : input.termMonths,
    matchPattern: hasRule ? input.matchPattern : null,
    matchType: hasRule ? input.matchType : null,
    matchAmount: hasRule ? (input.matchAmount ?? null) : null,
    note: input.note || null,
  };
}

export async function createLoan(rawInput: LoanInput) {
  const { householdId } = await requireUser();
  const input = loanSchema.parse(rawInput);
  const loan = await prisma.loan.create({
    data: {
      ...mapInputToLoanData(input),
      status: LoanStatuses.Active,
      householdId,
    },
    select: { id: true },
  });
  await syncLoanScheduleStatus(loan.id, householdId);
  revalidateLoanPages();
  return { ok: true as const };
}

export async function updateLoan(id: string, rawInput: LoanInput) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  const input = loanSchema.parse(rawInput);
  const existing = await assertLoanInHousehold(id, householdId);
  if (existing.type !== input.type) throw new Error("Loan type is immutable");
  await prisma.loan.update({
    where: { id, householdId },
    data: mapInputToLoanData(input),
  });
  await syncLoanScheduleStatus(id, householdId);
  revalidateLoanPages();
  return { ok: true as const };
}

export async function deleteLoan(id: string) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  await prisma.loan.delete({ where: { id, householdId } });
  revalidateLoanPages();
  return { ok: true as const };
}

const statusSchema = z.enum([
  LoanStatuses.Active,
  LoanStatuses.PaidOff,
  LoanStatuses.Closed,
]);

export async function setLoanStatus(id: string, status: LoanStatusValue) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  const parsed = statusSchema.parse(status);
  await prisma.loan.update({
    where: { id, householdId },
    data: { status: parsed },
  });
  revalidateLoanPages();
  return { ok: true as const };
}

export async function addLoanPause(loanId: string, rawInput: LoanPauseInput) {
  const { householdId } = await requireUser();
  idSchema.parse(loanId);
  const input = loanPauseSchema.parse(rawInput);
  await assertLoanInHousehold(loanId, householdId);
  await prisma.loanPause.create({ data: { ...input, loanId } });
  await syncLoanScheduleStatus(loanId, householdId);
  revalidateLoanPages();
  return { ok: true as const };
}

export async function updateLoanPause(id: string, rawInput: LoanPauseInput) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  const input = loanPauseSchema.parse(rawInput);
  const pause = await prisma.loanPause.findFirst({
    where: { id, loan: { householdId } },
    select: { id: true, loanId: true },
  });
  if (!pause) throw new Error("Pause not found");
  await prisma.loanPause.update({ where: { id: pause.id }, data: input });
  await syncLoanScheduleStatus(pause.loanId, householdId);
  revalidateLoanPages();
  return { ok: true as const };
}

export async function deleteLoanPause(id: string) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  const pause = await prisma.loanPause.findFirst({
    where: { id, loan: { householdId } },
    select: { id: true, loanId: true },
  });
  if (!pause) throw new Error("Pause not found");
  await prisma.loanPause.delete({ where: { id: pause.id } });
  await syncLoanScheduleStatus(pause.loanId, householdId);
  revalidateLoanPages();
  return { ok: true as const };
}

function isUniqueViolation(e: unknown) {
  return (
    e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002"
  );
}

export async function addRepaymentEvent(
  loanId: string,
  rawInput: RepaymentEventInput,
) {
  const { householdId } = await requireUser();
  idSchema.parse(loanId);
  const input = repaymentEventSchema.parse(rawInput);
  const loan = await assertLoanInHousehold(loanId, householdId);
  assertEventWithinLoan(input, loan);
  if (eventBeforeLoanStart(input, loan))
    return { error: "beforeLoanStart" as const };
  try {
    await prisma.loanRepaymentEvent.create({
      data: {
        ...input,
        newRemainingPayments: input.newRemainingPayments ?? null,
        note: input.note ?? null,
        loanId,
      },
    });
  } catch (e) {
    if (isUniqueViolation(e)) return { error: "duplicateEvent" as const };
    throw e;
  }
  await syncLoanScheduleStatus(loanId, householdId);
  revalidateLoanPages();
  return { ok: true as const };
}

export async function updateRepaymentEvent(
  id: string,
  rawInput: RepaymentEventInput,
) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  const input = repaymentEventSchema.parse(rawInput);
  const event = await prisma.loanRepaymentEvent.findFirst({
    where: { id, loan: { householdId } },
    select: {
      id: true,
      loanId: true,
      loan: { select: { type: true, startYear: true, startMonth: true } },
    },
  });
  if (!event) throw new Error("Repayment not found");
  assertEventWithinLoan(input, event.loan);
  if (eventBeforeLoanStart(input, event.loan))
    return { error: "beforeLoanStart" as const };
  try {
    await prisma.loanRepaymentEvent.update({
      where: { id },
      data: {
        ...input,
        newRemainingPayments: input.newRemainingPayments ?? null,
        note: input.note ?? null,
      },
    });
  } catch (e) {
    if (isUniqueViolation(e)) return { error: "duplicateEvent" as const };
    throw e;
  }
  await syncLoanScheduleStatus(event.loanId, householdId);
  revalidateLoanPages();
  return { ok: true as const };
}

export async function deleteRepaymentEvent(id: string) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  const event = await prisma.loanRepaymentEvent.findFirst({
    where: { id, loan: { householdId } },
    select: { id: true, loanId: true },
  });
  if (!event) throw new Error("Repayment not found");
  await prisma.loanRepaymentEvent.delete({ where: { id } });
  await syncLoanScheduleStatus(event.loanId, householdId);
  revalidateLoanPages();
  return { ok: true as const };
}

function mapInputToOfferData(input: LoanOfferInput) {
  const isPrime = input.rateType === LoanRateTypes.Prime;
  return {
    name: input.name,
    lender: input.lender || null,
    principal: input.principal,
    termMonths: input.termMonths,
    rateType: input.rateType,
    annualRatePct: isPrime ? null : input.annualRatePct,
    spreadPct: isPrime ? input.spreadPct : null,
    note: input.note || null,
  };
}

export async function createLoanOffer(rawInput: LoanOfferInput) {
  const { householdId } = await requireUser();
  const input = loanOfferSchema.parse(rawInput);
  await prisma.loanOffer.create({
    data: { ...mapInputToOfferData(input), householdId },
  });
  revalidatePath("/loans");
  return { ok: true as const };
}

export async function updateLoanOffer(id: string, rawInput: LoanOfferInput) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  const input = loanOfferSchema.parse(rawInput);
  const { count } = await prisma.loanOffer.updateMany({
    where: { id, householdId },
    data: mapInputToOfferData(input),
  });
  if (count === 0) throw new Error("Offer not found");
  revalidatePath("/loans");
  return { ok: true as const };
}

export async function deleteLoanOffer(id: string) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  const { count } = await prisma.loanOffer.deleteMany({
    where: { id, householdId },
  });
  if (count === 0) throw new Error("Offer not found");
  revalidatePath("/loans");
  return { ok: true as const };
}

export async function setTransactionsLoan(
  transactionIds: string[],
  loanId: string | null,
) {
  const { householdId } = await requireUser();
  const ids = z.array(idSchema).min(1).parse(transactionIds);
  let categoryPatch: { categoryId: string } | undefined;
  if (loanId !== null) {
    idSchema.parse(loanId);
    await assertLoanInHousehold(loanId, householdId);
    categoryPatch = { categoryId: await getLoansCategoryId(householdId) };
  }
  await prisma.transaction.updateMany({
    where: { id: { in: ids }, householdId, portfolioId: null },
    data: { loanId, ...categoryPatch },
  });
  revalidateLoanPages();
  return { ok: true as const };
}
