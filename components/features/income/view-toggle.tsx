"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useI18n } from "@/lib/i18n/context";
import { Tabs } from "@/components/ui/tabs/Tabs";
import { View, type ViewMode } from "./types";

export function ViewToggle({ view }: { view: ViewMode }) {
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function handleViewChange(next: string) {
    const searchParams = new URLSearchParams(params);
    if (next === View.Year) searchParams.set("view", View.Year);
    else searchParams.delete("view");
    router.push(`${pathname}?${searchParams.toString()}`);
  }

  return (
    <Tabs
      value={view}
      onValueChange={handleViewChange}
      items={[
        { value: View.Month, label: t.income.monthView },
        { value: View.Year, label: t.income.yearView },
      ]}
    />
  );
}
