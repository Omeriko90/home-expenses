"use client";

import * as React from "react";
import { useI18n } from "@/lib/i18n/context";
import { Button } from "@/components/ui/button";

export function BulkActionBar({
  count,
  onClear,
  children,
}: {
  count: number;
  onClear: () => void;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  if (count === 0) return null;
  return (
    <div className="fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 mx-auto flex w-fit items-center gap-3 rounded-full border border-border bg-surface px-4 py-2 shadow-lg">
      <span className="text-sm font-medium">
        {t.common.selectedCount.replace("{n}", String(count))}
      </span>
      <Button variant="ghost" size="sm" onClick={onClear}>
        {t.common.clearSelection}
      </Button>
      {children}
    </div>
  );
}
