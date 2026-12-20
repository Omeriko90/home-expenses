"use client";

import { useState } from "react";
import { ChevronDown, RotateCcw, Trash2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import { cn, formatMoney } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/shared/icon-button";
import { formatMonthKey, LoanStatuses, type LoanRow } from "./types";

export function ArchivedLoans({
  loans,
  onReopen,
  onDelete,
}: {
  loans: LoanRow[];
  onReopen: (loan: LoanRow) => void;
  onDelete: (loan: LoanRow) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  return (
    <Card className="overflow-hidden">
      <Button
        variant="ghost"
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        className="w-full justify-between rounded-none px-4 py-3 font-medium text-muted-foreground hover:text-foreground"
      >
        <span>
          {t.loans.archivedLoans} ({loans.length})
        </span>
        <ChevronDown
          className={cn("size-4 transition-transform", open && "rotate-180")}
        />
      </Button>
      {open && (
        <div className="divide-y divide-border border-t border-border">
          {loans.map((loan) => (
            <div key={loan.id} className="flex items-center gap-3 px-4 py-2.5">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5 opacity-70">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-medium line-through">
                    {loan.name}
                  </span>
                  <Badge
                    variant={
                      loan.status === LoanStatuses.PaidOff
                        ? "success"
                        : "default"
                    }
                  >
                    {loan.status === LoanStatuses.PaidOff
                      ? t.loans.statusPaidOff
                      : t.loans.statusClosed}
                  </Badge>
                </div>
                <span className="text-xs text-muted-foreground tnum">
                  {formatMoney(loan.computed.remainingBalance)} ·{" "}
                  {formatMonthKey(loan.startYear, loan.startMonth)}
                </span>
              </div>
              <IconButton label={t.loans.reopen} onClick={() => onReopen(loan)}>
                <RotateCcw />
              </IconButton>
              <IconButton
                label={t.common.delete}
                onClick={() => onDelete(loan)}
              >
                <Trash2 />
              </IconButton>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
