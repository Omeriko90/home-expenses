"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { idSchema } from "@/lib/validate";
import { billingPeriod } from "@/lib/billing";
import { getDebitDay, getLoansCategoryId } from "@/lib/household";
import { normalizeBusinessName } from "@/lib/utils";
import { LoanStatuses, type MatchTypeValue } from "@/lib/schemas/loans";
import {
  parseFile,
  type ColumnMapping,
  type Provider,
  type RawGrid,
} from "@/lib/importers";
import {
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  MAX_IMPORT_COLS,
} from "@/lib/importers/limits";

export type ImportLoanOption = {
  id: string;
  name: string;
  matchPattern: string | null;
  matchType: MatchTypeValue | null;
  matchAmount: number | null;
};

export type ParseResult = {
  provider: Provider;
  headerRow: string[];
  grid: RawGrid;
  mapping: ColumnMapping;
  categories: { id: string; name: string; type: "EXPENSE" | "INVESTMENT" }[];
  mappings: { pattern: string; categoryId: string }[];
  activeLoans: ImportLoanOption[];
};

export async function parseImport(
  formData: FormData,
): Promise<ParseResult | { error: "fileTooLarge" }> {
  const { householdId } = await requireUser();
  const file = formData.get("file");
  if (!(file instanceof File)) throw new Error("No file");
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return { error: "fileTooLarge" as const };
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const parsed = parseFile(buffer, file.name);
  if (
    parsed.grid.length > MAX_IMPORT_ROWS ||
    parsed.headerRow.length > MAX_IMPORT_COLS ||
    parsed.grid.some((row) => row.length > MAX_IMPORT_COLS)
  ) {
    return { error: "fileTooLarge" as const };
  }

  const [categories, mappings, loans] = await Promise.all([
    prisma.category.findMany({
      where: { archived: false, householdId },
      select: { id: true, name: true, type: true },
      orderBy: { name: "asc" },
    }),
    prisma.businessMapping.findMany({
      where: { householdId },
      select: { pattern: true, categoryId: true },
    }),
    prisma.loan.findMany({
      where: { householdId, status: LoanStatuses.Active },
      select: {
        id: true,
        name: true,
        matchPattern: true,
        matchType: true,
        matchAmount: true,
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  return {
    provider: parsed.provider,
    headerRow: parsed.headerRow,
    grid: parsed.grid,
    mapping: parsed.mapping,
    categories,
    mappings,
    activeLoans: loans.map((loan) => ({
      id: loan.id,
      name: loan.name,
      matchPattern: loan.matchPattern,
      matchType: loan.matchType,
      matchAmount: loan.matchAmount === null ? null : Number(loan.matchAmount),
    })),
  };
}

const commitRowSchema = z.object({
  date: z.string().min(1), // ISO
  businessName: z.string().min(1).max(200),
  rawBusinessName: z.string().max(200),
  amount: z.number(),
  categoryId: idSchema.nullable(),
  kind: z.enum(["FIXED", "VARIABLE"]),
  rawFileCategory: z.string().max(200).nullable(),
  loanId: idSchema.nullable(),
});

export type CommitRow = z.infer<typeof commitRowSchema>;

export async function commitImport(input: CommitRow[]) {
  const user = await requireUser();
  const rows = z.array(commitRowSchema).max(MAX_IMPORT_ROWS).parse(input);
  if (rows.length === 0)
    return { created: 0, months: [] as { year: number; month: number }[] };

  if (rows.some((r) => r.categoryId === null && r.loanId === null))
    throw new Error("Category required");

  const categoryIds = [
    ...new Set(rows.flatMap((r) => (r.categoryId === null ? [] : [r.categoryId]))),
  ];
  const loanIds = [
    ...new Set(rows.flatMap((r) => (r.loanId === null ? [] : [r.loanId]))),
  ];
  const hasLoanRows = loanIds.length > 0;
  const [owned, debitDay, ownedLoans, loansCategoryId] = await Promise.all([
    prisma.category.count({
      where: { id: { in: categoryIds }, householdId: user.householdId },
    }),
    getDebitDay(user.householdId),
    prisma.loan.count({
      where: {
        id: { in: loanIds },
        householdId: user.householdId,
        status: LoanStatuses.Active,
      },
    }),
    hasLoanRows ? getLoansCategoryId(user.householdId) : null,
  ]);
  if (owned !== categoryIds.length) throw new Error("Category not found");
  if (ownedLoans !== loanIds.length) throw new Error("Loan not found");

  const periods = new Map<string, { year: number; month: number }>();
  await prisma.transaction.createMany({
    data: rows.map((r) => {
      const date = new Date(r.date);
      const period = billingPeriod(date, debitDay);
      periods.set(`${period.year}-${period.month}`, period);
      const categoryId =
        r.loanId !== null && loansCategoryId !== null
          ? loansCategoryId
          : r.categoryId;
      if (categoryId === null) throw new Error("Category required");
      return {
        date,
        businessName: r.businessName,
        rawBusinessName: r.rawBusinessName,
        rawFileCategory: r.rawFileCategory,
        amount: r.amount,
        categoryId,
        kind: r.kind,
        loanId: r.loanId,
        ...period,
        createdByUserId: user.id,
        householdId: user.householdId,
      };
    }),
  });

  // Learn: upsert a mapping per distinct normalized business -> category.
  const byPattern = new Map<string, string>();
  for (const r of rows) {
    if (r.loanId !== null || r.categoryId === null) continue;
    const key = normalizeBusinessName(r.businessName);
    if (key) byPattern.set(key, r.categoryId);
  }
  for (const [pattern, categoryId] of byPattern) {
    await prisma.businessMapping.upsert({
      where: {
        householdId_pattern: { householdId: user.householdId, pattern },
      },
      update: { categoryId, hitCount: { increment: 1 } },
      create: { pattern, categoryId, householdId: user.householdId },
    });
  }

  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  return {
    created: rows.length,
    months: [...periods.values()].sort(
      (a, b) => a.year - b.year || a.month - b.month,
    ),
  };
}
