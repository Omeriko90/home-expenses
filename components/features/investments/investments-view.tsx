"use client";

import * as React from "react";
import { TrendingUp } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import type { PortfolioSummary, YearlyInvestmentTotal } from "@/lib/summary";
import { EmptyState } from "@/components/shared/empty-state";
import { type AutocompleteOption } from "@/components/shared/autocomplete";
import { INVESTMENT_TYPE_PRESETS } from "@/lib/investment-types";
import type {
  TxRow,
  TxCategory,
} from "@/components/features/transactions/transaction-form";
import { Select } from "@/components/ui/select/Select";
import { InvestmentCharts } from "./investment-charts";
import { GroupSummaryCards } from "./group-summary-cards";
import { PortfolioSection } from "./portfolio-section";
import { YearSelect } from "@/components/shared/year-select";
import { Tabs } from "@/components/ui/tabs/Tabs";

export function InvestmentsView({
  year,
  years,
  portfolios,
  yearlyTotals,
  investmentCategories,
  depositsByPortfolio,
}: {
  year: number;
  years: number[];
  portfolios: PortfolioSummary[];
  yearlyTotals: YearlyInvestmentTotal[];
  investmentCategories: TxCategory[];
  depositsByPortfolio: Record<string, TxRow[]>;
}) {
  const { t } = useI18n();
  const [tab, setTab] = React.useState<"MAIN" | "KIDS">("MAIN");
  const [typeFilter, setTypeFilter] = React.useState<string | null>(null);

  const main = portfolios.filter((p) => p.group === "MAIN");
  const kids = portfolios.filter((p) => p.group === "KIDS");

  const usedTypes = [
    ...new Set(portfolios.flatMap((p) => p.holdings.map((h) => h.type))),
  ].filter(Boolean);
  const typeOptions: AutocompleteOption[] = [
    ...usedTypes,
    ...INVESTMENT_TYPE_PRESETS.filter((p) => !usedTypes.includes(p)),
  ].map((v) => ({ value: v, label: v }));

  if (portfolios.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-end">
          <YearSelect year={year} years={years} />
        </div>
        <EmptyState icon={<TrendingUp />} title={t.investments.empty} />
      </div>
    );
  }

  const groupTabs = (["MAIN", "KIDS"] as const).map((group) => {
    const groupPortfolios = group === "MAIN" ? main : kids;
    const shown = typeFilter
      ? groupPortfolios.filter((portfolio) =>
          portfolio.holdings.some((holding) => holding.type === typeFilter),
        )
      : groupPortfolios;
    return {
      value: group,
      label: group === "MAIN" ? t.investments.main : t.investments.kids,
      contentClassName: "flex flex-col gap-6",
      content:
        shown.length === 0 ? (
          <EmptyState icon={<TrendingUp />} title={t.investments.empty} />
        ) : (
          <>
            <GroupSummaryCards portfolios={shown} typeFilter={typeFilter} />
            <InvestmentCharts
              portfolios={groupPortfolios}
              yearlyTotals={yearlyTotals}
              group={group}
              type={typeFilter}
            />
            {shown.map((portfolio) => (
              <PortfolioSection
                key={portfolio.id}
                portfolio={portfolio}
                year={year}
                years={years}
                typeFilter={typeFilter}
                typeOptions={typeOptions}
                investmentCategories={investmentCategories}
                deposits={depositsByPortfolio[portfolio.id] ?? []}
              />
            ))}
          </>
        ),
    };
  });

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(value as typeof tab)}
      items={groupTabs}
      actions={
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Select
            value={typeFilter ?? "all"}
            onValueChange={(value) =>
              setTypeFilter(value === "all" ? null : value)
            }
            className="min-w-0 flex-1 sm:w-44 sm:flex-none"
            options={[
              { value: "all", label: t.investments.allTypes },
              ...usedTypes.map((type) => ({ value: type, label: type })),
            ]}
          />
          <YearSelect
            year={year}
            years={years}
            className="w-auto min-w-0 flex-1 sm:w-28 sm:flex-none"
          />
        </div>
      }
    />
  );
}
