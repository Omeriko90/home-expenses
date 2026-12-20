"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { idSchema } from "@/lib/validate";
import {
  loanSchema,
  loanPauseSchema,
  repaymentEventSchema,
  LoanStatuses,
  LoanTypes,
  type LoanInput,
  type LoanPauseInput,
  type RepaymentEventInput,
  type LoanStatusValue,
} from "@/lib/schemas/loans";

function revalidateLoanPages() {
  revalidatePath("/loans");
  revalidatePath("/planning");
}

async function assertLoanInHousehold(loanId: string, householdId: string) {
  const loan = await prisma.loan.findFirst({
    where: { id: loanId, householdId },
    select: { id: true, type: true },
  });
  if (!loan) throw new Error("Loan not found");
  return loan;
}

function mapInputToLoanData(input: LoanInput) {
  const isFixed = input.type === LoanTypes.Fixed;
  const hasRule = input.matchPattern != null;
  return {
    name: input.name,
    lender: input.lender || null,
    type: input.type,
    status: input.status ?? LoanStatuses.Active,
    startYear: input.startYear,
    startMonth: input.startMonth,
    monthlyPayment: isFixed ? input.monthlyPayment : null,
    totalPayments: isFixed ? input.totalPayments : null,
    principal: isFixed ? null : input.principal,
    annualRatePct: isFixed ? null : input.annualRatePct,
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
  await prisma.loan.create({
    data: { ...mapInputToLoanData(input), householdId },
  });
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
  revalidateLoanPages();
  return { ok: true as const };
}

export async function deleteLoan(id: string) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  await prisma.loan.delete({ where: { id, householdId } });
  revalidateLoanPages();
  revalidatePath("/transactions");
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
  revalidateLoanPages();
  return { ok: true as const };
}

export async function updateLoanPause(id: string, rawInput: LoanPauseInput) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  const input = loanPauseSchema.parse(rawInput);
  const pause = await prisma.loanPause.findFirst({
    where: { id, loan: { householdId } },
    select: { id: true },
  });
  if (!pause) throw new Error("Pause not found");
  await prisma.loanPause.update({ where: { id }, data: input });
  revalidateLoanPages();
  return { ok: true as const };
}

export async function deleteLoanPause(id: string) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  const pause = await prisma.loanPause.findFirst({
    where: { id, loan: { householdId } },
    select: { id: true },
  });
  if (!pause) throw new Error("Pause not found");
  await prisma.loanPause.delete({ where: { id } });
  revalidateLoanPages();
  return { ok: true as const };
}

export async function addRepaymentEvent(
  loanId: string,
  rawInput: RepaymentEventInput,
) {
  const { householdId } = await requireUser();
  idSchema.parse(loanId);
  const input = repaymentEventSchema.parse(rawInput);
  const loan = await assertLoanInHousehold(loanId, householdId);
  if (loan.type !== LoanTypes.Fixed && input.newRemainingPayments != null)
    throw new Error("newRemainingPayments is only valid for fixed loans");
  await prisma.loanRepaymentEvent.create({
    data: {
      ...input,
      newRemainingPayments: input.newRemainingPayments ?? null,
      note: input.note ?? null,
      loanId,
    },
  });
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
    select: { id: true, loan: { select: { type: true } } },
  });
  if (!event) throw new Error("Repayment not found");
  if (event.loan.type !== LoanTypes.Fixed && input.newRemainingPayments != null)
    throw new Error("newRemainingPayments is only valid for fixed loans");
  await prisma.loanRepaymentEvent.update({
    where: { id },
    data: {
      ...input,
      newRemainingPayments: input.newRemainingPayments ?? null,
      note: input.note ?? null,
    },
  });
  revalidateLoanPages();
  return { ok: true as const };
}

export async function deleteRepaymentEvent(id: string) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  const event = await prisma.loanRepaymentEvent.findFirst({
    where: { id, loan: { householdId } },
    select: { id: true },
  });
  if (!event) throw new Error("Repayment not found");
  await prisma.loanRepaymentEvent.delete({ where: { id } });
  revalidateLoanPages();
  return { ok: true as const };
}

export async function setTransactionsLoan(
  transactionIds: string[],
  loanId: string | null,
) {
  const { householdId } = await requireUser();
  const ids = z.array(idSchema).min(1).parse(transactionIds);
  if (loanId !== null) {
    idSchema.parse(loanId);
    await assertLoanInHousehold(loanId, householdId);
  }
  await prisma.transaction.updateMany({
    where: { id: { in: ids }, householdId },
    data: { loanId },
  });
  revalidateLoanPages();
  revalidatePath("/transactions");
  return { ok: true as const };
}
