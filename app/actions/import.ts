"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { idSchema } from "@/lib/validate";
import { billingPeriod } from "@/lib/billing";
import { getDebitDay } from "@/lib/household";
import { normalizeBusinessName } from "@/lib/utils";
import {
  parseFile,
  type ColumnMapping,
  type Provider,
  type RawGrid,
} from "@/lib/importers";

export type ParseResult = {
  provider: Provider;
  headerRow: string[];
  grid: RawGrid;
  mapping: ColumnMapping;
  categories: { id: string; name: string; type: "EXPENSE" | "INVESTMENT" }[];
  mappings: { pattern: string; categoryId: string }[];
};

export async function parseImport(formData: FormData): Promise<ParseResult> {
  const { householdId } = await requireUser();
  const file = formData.get("file");
  if (!(file instanceof File)) throw new Error("No file");
  const buffer = Buffer.from(await file.arrayBuffer());
  const parsed = parseFile(buffer, file.name);

  const [categories, mappings] = await Promise.all([
    prisma.category.findMany({
      where: { archived: false, householdId },
      select: { id: true, name: true, type: true },
      orderBy: { name: "asc" },
    }),
    prisma.businessMapping.findMany({
      where: { householdId },
      select: { pattern: true, categoryId: true },
    }),
  ]);

  return {
    provider: parsed.provider,
    headerRow: parsed.headerRow,
    grid: parsed.grid,
    mapping: parsed.mapping,
    categories,
    mappings,
  };
}

const commitRowSchema = z.object({
  date: z.string().min(1), // ISO
  businessName: z.string().min(1).max(200),
  rawBusinessName: z.string().max(200),
  amount: z.number(),
  categoryId: idSchema,
  kind: z.enum(["FIXED", "VARIABLE"]),
  rawFileCategory: z.string().max(200).nullable(),
});

export type CommitRow = z.infer<typeof commitRowSchema>;

export async function commitImport(input: CommitRow[]) {
  const user = await requireUser();
  const rows = z.array(commitRowSchema).parse(input);
  if (rows.length === 0)
    return { created: 0, months: [] as { year: number; month: number }[] };

  // The category FK is not household-scoped at the DB level — verify every
  // referenced category belongs to the household before writing.
  const categoryIds = [...new Set(rows.map((r) => r.categoryId))];
  const [owned, debitDay, loanRules] = await Promise.all([
    prisma.category.count({
      where: { id: { in: categoryIds }, householdId: user.householdId },
    }),
    getDebitDay(user.householdId),
    prisma.loan.findMany({
      where: {
        householdId: user.householdId,
        status: "ACTIVE",
        matchPattern: { not: null },
      },
      select: {
        id: true,
        matchPattern: true,
        matchType: true,
        matchAmount: true,
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  if (owned !== categoryIds.length) throw new Error("Category not found");

  const matchLoanId = (businessName: string, amount: number): string | null => {
    const normalized = normalizeBusinessName(businessName);
    for (const rule of loanRules) {
      const pattern = normalizeBusinessName(rule.matchPattern ?? "");
      if (!pattern) continue;
      const patternHit =
        rule.matchType === "EXACT"
          ? normalized === pattern
          : normalized.includes(pattern);
      if (!patternHit) continue;
      if (
        rule.matchAmount !== null &&
        Math.abs(amount - Number(rule.matchAmount)) >= 0.005
      )
        continue;
      return rule.id;
    }
    return null;
  };

  const periods = new Map<string, { year: number; month: number }>();
  await prisma.transaction.createMany({
    data: rows.map((r) => {
      const date = new Date(r.date);
      const period = billingPeriod(date, debitDay);
      periods.set(`${period.year}-${period.month}`, period);
      return {
        date,
        businessName: r.businessName,
        rawBusinessName: r.rawBusinessName,
        rawFileCategory: r.rawFileCategory,
        amount: r.amount,
        categoryId: r.categoryId,
        kind: r.kind,
        loanId: matchLoanId(r.businessName, r.amount),
        ...period,
        createdByUserId: user.id,
        householdId: user.householdId,
      };
    }),
  });

  // Learn: upsert a mapping per distinct normalized business -> category.
  const byPattern = new Map<string, string>();
  for (const r of rows) {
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
