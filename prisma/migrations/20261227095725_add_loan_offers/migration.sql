-- CreateTable
CREATE TABLE "LoanOffer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "lender" TEXT,
    "principal" DECIMAL(12,2) NOT NULL,
    "termMonths" INTEGER NOT NULL,
    "rateType" "LoanRateType" NOT NULL DEFAULT 'FIXED',
    "annualRatePct" DECIMAL(6,3),
    "spreadPct" DECIMAL(6,3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "householdId" TEXT NOT NULL,

    CONSTRAINT "LoanOffer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LoanOffer_householdId_idx" ON "LoanOffer"("householdId");

-- AddForeignKey
ALTER TABLE "LoanOffer" ADD CONSTRAINT "LoanOffer_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
