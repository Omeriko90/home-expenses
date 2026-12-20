-- CreateEnum
CREATE TYPE "LoanType" AS ENUM ('FIXED', 'AMORTIZED');

-- CreateEnum
CREATE TYPE "LoanStatus" AS ENUM ('ACTIVE', 'PAID_OFF', 'CLOSED');

-- CreateEnum
CREATE TYPE "RepaymentStrategy" AS ENUM ('SHORTEN_TERM', 'REDUCE_PAYMENT');

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "loanId" TEXT;

-- CreateTable
CREATE TABLE "Loan" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "lender" TEXT,
    "type" "LoanType" NOT NULL,
    "status" "LoanStatus" NOT NULL DEFAULT 'ACTIVE',
    "startYear" INTEGER NOT NULL,
    "startMonth" INTEGER NOT NULL,
    "monthlyPayment" DECIMAL(12,2),
    "totalPayments" INTEGER,
    "principal" DECIMAL(12,2),
    "annualRatePct" DECIMAL(6,3),
    "termMonths" INTEGER,
    "matchPattern" TEXT,
    "matchType" "MappingMatch",
    "matchAmount" DECIMAL(12,2),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "householdId" TEXT NOT NULL,

    CONSTRAINT "Loan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoanPause" (
    "id" TEXT NOT NULL,
    "startYear" INTEGER NOT NULL,
    "startMonth" INTEGER NOT NULL,
    "endYear" INTEGER,
    "endMonth" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "loanId" TEXT NOT NULL,

    CONSTRAINT "LoanPause_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoanRepaymentEvent" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "strategy" "RepaymentStrategy" NOT NULL,
    "newRemainingPayments" INTEGER,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "loanId" TEXT NOT NULL,

    CONSTRAINT "LoanRepaymentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Loan_householdId_status_idx" ON "Loan"("householdId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Loan_householdId_name_key" ON "Loan"("householdId", "name");

-- CreateIndex
CREATE INDEX "LoanPause_loanId_idx" ON "LoanPause"("loanId");

-- CreateIndex
CREATE INDEX "LoanRepaymentEvent_loanId_idx" ON "LoanRepaymentEvent"("loanId");

-- CreateIndex
CREATE INDEX "Transaction_loanId_idx" ON "Transaction"("loanId");

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanPause" ADD CONSTRAINT "LoanPause_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanRepaymentEvent" ADD CONSTRAINT "LoanRepaymentEvent_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
