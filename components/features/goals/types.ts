import type { GoalProgress } from "@/lib/goal-progress";

export type Milestone = { id: string; title: string; done: boolean };

export type Goal = {
  id: string;
  title: string;
  type: "NUMERIC" | "CHECKLIST";
  note?: string;
  target?: number;
  targetPercent?: number;
  current: number;
  linkKind:
    | "NONE"
    | "CATEGORY"
    | "INVESTMENT_TOTAL"
    | "BUDGET_CAP"
    | "NET_WORTH_GROWTH"
    | "DEPOSITS";
  linkCategoryId?: string;
  linkCategoryName?: string;
  progress: GoalProgress;
  milestones: Milestone[];
};

export type GoalCategory = { id: string; name: string };
