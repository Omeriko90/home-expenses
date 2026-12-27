-- CreateEnum
CREATE TYPE "LoanRateType" AS ENUM ('FIXED', 'PRIME');

-- AlterTable
ALTER TABLE "Loan" ADD COLUMN     "rateType" "LoanRateType" NOT NULL DEFAULT 'FIXED',
ADD COLUMN     "spreadPct" DECIMAL(6,3);

-- CreateTable
CREATE TABLE "BoiRate" (
    "id" TEXT NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "ratePct" DECIMAL(6,3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BoiRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BoiRateSyncState" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "lastFetchedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BoiRateSyncState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BoiRate_effectiveDate_key" ON "BoiRate"("effectiveDate");
