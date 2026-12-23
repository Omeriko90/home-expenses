-- CreateIndex
CREATE UNIQUE INDEX "LoanRepaymentEvent_loanId_year_month_strategy_key" ON "LoanRepaymentEvent"("loanId", "year", "month", "strategy");
