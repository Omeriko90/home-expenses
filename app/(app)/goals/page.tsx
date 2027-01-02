import { prisma } from "@/lib/db";
import { getPlanningYear, getYears, resolveYear, withYear } from "@/lib/years";
import { getGoalContext, toGoalLike } from "@/lib/goals";
import { resolveGoalProgress } from "@/lib/goal-progress";
import { requireUser } from "@/lib/session";
import { GoalsView } from "@/components/features/goals/goals-view";

export default async function GoalsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const sp = await searchParams;
  const { householdId } = await requireUser();
  const planningYear = getPlanningYear();
  const years = withYear(await getYears(householdId), planningYear);
  const year = resolveYear(years, sp.year);

  const [goals, categories] = await Promise.all([
    prisma.goal.findMany({
      where: { year, householdId },
      orderBy: { createdAt: "asc" },
      include: {
        // id tie-breaks bulk-created milestones that share a createdAt timestamp
        milestones: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
        linkCategory: { select: { id: true, name: true } },
      },
    }),
    prisma.category.findMany({
      where: { archived: false, householdId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const ctx = await getGoalContext(year, householdId);
  const rows = goals.map((g) => ({
    id: g.id,
    title: g.title,
    type: g.type,
    note: g.note ?? undefined,
    target: g.targetAmount ? Number(g.targetAmount) : undefined,
    targetPercent: g.targetPercent ? Number(g.targetPercent) : undefined,
    current: Number(g.currentAmount ?? 0),
    linkKind: g.linkKind,
    linkCategoryId: g.linkCategoryId ?? undefined,
    linkCategoryName: g.linkCategory?.name,
    progress: resolveGoalProgress(toGoalLike(g), ctx),
    milestones: g.milestones.map((m) => ({
      id: m.id,
      title: m.title,
      done: m.done,
    })),
  }));

  return (
    <GoalsView
      year={year}
      years={years}
      planningYear={planningYear}
      goals={rows}
      categories={categories}
    />
  );
}
