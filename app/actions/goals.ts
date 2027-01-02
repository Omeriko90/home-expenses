"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { idSchema } from "@/lib/validate";
import { goalSchema, type GoalInput } from "@/lib/schemas/goals";
import { diffMilestones } from "@/lib/goal-milestones";

export type { GoalInput };

async function assertCategoryInHousehold(
  categoryId: string,
  householdId: string,
) {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, householdId },
    select: { id: true },
  });
  if (!category) throw new Error("Category not found");
}

export async function createGoal(input: GoalInput) {
  const { householdId } = await requireUser();
  const d = goalSchema.parse(input);
  if (d.linkKind === "CATEGORY" && d.linkCategoryId) {
    await assertCategoryInHousehold(d.linkCategoryId, householdId);
  }
  await prisma.goal.create({
    data: {
      title: d.title,
      year: d.year,
      type: d.type,
      note: d.note ?? null,
      targetAmount:
        d.type === "NUMERIC" &&
        d.linkKind !== "BUDGET_CAP" &&
        d.linkKind !== "NET_WORTH_GROWTH"
          ? (d.targetAmount ?? 0)
          : null,
      targetPercent:
        d.type === "NUMERIC" && d.linkKind === "NET_WORTH_GROWTH"
          ? (d.targetPercent ?? 0)
          : null,
      currentAmount:
        d.type === "NUMERIC" && d.linkKind === "NONE"
          ? (d.currentAmount ?? 0)
          : null,
      linkKind: d.type === "NUMERIC" ? d.linkKind : "NONE",
      linkCategoryId: d.linkKind === "CATEGORY" ? (d.linkCategoryId ?? null) : null,
      householdId,
      milestones:
        d.type === "CHECKLIST" && d.milestones
          ? {
              create: d.milestones
                .filter((m) => m.title.trim())
                .map((m) => ({ title: m.title.trim() })),
            }
          : undefined,
    },
  });
  revalidatePath("/goals");
  return { ok: true as const };
}

export async function updateGoal(id: string, input: GoalInput) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  const d = goalSchema.parse(input);
  if (d.linkKind === "CATEGORY" && d.linkCategoryId) {
    await assertCategoryInHousehold(d.linkCategoryId, householdId);
  }
  const existing = await prisma.goal.findFirst({
    where: { id, householdId },
    select: { type: true, milestones: { select: { id: true, title: true } } },
  });
  if (!existing) return { error: "notFound" as const };
  const diff =
    existing.type === "CHECKLIST"
      ? diffMilestones(existing.milestones, d.milestones ?? [])
      : null;
  await prisma.$transaction([
    prisma.goal.update({
      where: { id, householdId },
      data: {
        title: d.title,
        year: d.year,
        note: d.note ?? null,
        targetAmount:
          d.type === "NUMERIC" &&
          d.linkKind !== "BUDGET_CAP" &&
          d.linkKind !== "NET_WORTH_GROWTH"
            ? (d.targetAmount ?? 0)
            : null,
        targetPercent:
          d.type === "NUMERIC" && d.linkKind === "NET_WORTH_GROWTH"
            ? (d.targetPercent ?? 0)
            : null,
        currentAmount:
          d.type === "NUMERIC" && d.linkKind === "NONE"
            ? (d.currentAmount ?? 0)
            : null,
        linkKind: d.type === "NUMERIC" ? d.linkKind : "NONE",
        linkCategoryId:
          d.linkKind === "CATEGORY" ? (d.linkCategoryId ?? null) : null,
      },
    }),
    ...(diff
      ? [
          ...(diff.toDelete.length
            ? [
                prisma.goalMilestone.deleteMany({
                  where: { id: { in: diff.toDelete }, goalId: id },
                }),
              ]
            : []),
          ...diff.toUpdate.map((m) =>
            prisma.goalMilestone.update({
              where: { id: m.id, goalId: id },
              data: { title: m.title },
            }),
          ),
          ...(diff.toCreate.length
            ? [
                prisma.goalMilestone.createMany({
                  data: diff.toCreate.map((m) => ({ goalId: id, title: m.title })),
                }),
              ]
            : []),
        ]
      : []),
  ]);
  revalidatePath("/goals");
  return { ok: true as const };
}

export async function deleteGoal(id: string) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  await prisma.goal.delete({ where: { id, householdId } });
  revalidatePath("/goals");
  return { ok: true as const };
}

export async function toggleMilestone(id: string, done: boolean) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  z.boolean().parse(done);
  await prisma.goalMilestone.update({
    where: { id, goal: { householdId } },
    data: { done },
  });
  revalidatePath("/goals");
  return { ok: true as const };
}

export async function addMilestone(goalId: string, title: string) {
  const { householdId } = await requireUser();
  idSchema.parse(goalId);
  title = z.string().min(1).max(200).parse(title);
  const goal = await prisma.goal.findFirst({
    where: { id: goalId, householdId },
    select: { id: true },
  });
  if (!goal) return { error: "notFound" as const };
  await prisma.goalMilestone.create({
    data: { goalId, title },
  });
  revalidatePath("/goals");
  return { ok: true as const };
}

export async function deleteMilestone(id: string) {
  const { householdId } = await requireUser();
  idSchema.parse(id);
  await prisma.goalMilestone.delete({
    where: { id, goal: { householdId } },
  });
  revalidatePath("/goals");
  return { ok: true as const };
}
