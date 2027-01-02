-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "GoalLinkKind" ADD VALUE 'BUDGET_CAP';
ALTER TYPE "GoalLinkKind" ADD VALUE 'NET_WORTH_GROWTH';
ALTER TYPE "GoalLinkKind" ADD VALUE 'DEPOSITS';

-- AlterTable
ALTER TABLE "Goal" ADD COLUMN     "targetPercent" DECIMAL(6,2);
