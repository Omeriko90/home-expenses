"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { updateDebitDay } from "@/app/actions/settings";
import { useI18n } from "@/lib/i18n/context";
import { DEBIT_DAYS } from "@/lib/billing";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

export function DebitDayCard({
  debitDay,
  isAdmin,
}: {
  debitDay: number;
  isAdmin: boolean;
}) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const [pendingDay, setPendingDay] = useState<number | null>(null);

  function confirmChange() {
    if (pendingDay === null) return;
    startTransition(async () => {
      await updateDebitDay(pendingDay);
      setPendingDay(null);
      toast.success(t.settings.saved);
    });
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{t.settings.debitDay}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {DEBIT_DAYS.map((day) => (
            <Button
              key={day}
              variant={day === debitDay ? "primary" : "outline"}
              size="sm"
              disabled={!isAdmin || pending}
              onClick={() => day !== debitDay && setPendingDay(day)}
            >
              {t.settings.debitDayOf.replace("{d}", String(day))}
            </Button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          {t.settings.debitDayHint}
        </p>
      </CardContent>

      {pendingDay !== null && (
        <ConfirmDialog
          open
          onClose={() => setPendingDay(null)}
          title={t.settings.debitDayConfirmTitle}
          description={t.settings.debitDayConfirm}
          onConfirm={confirmChange}
          loading={pending}
        />
      )}
    </Card>
  );
}
