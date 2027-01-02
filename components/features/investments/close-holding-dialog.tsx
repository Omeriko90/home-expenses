"use client";

import { useMemo, useTransition } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { useI18n } from "@/lib/i18n/context";
import { closeHolding } from "@/app/actions/investments";
import { FormDialog } from "@/components/ui/form/form-dialog";
import { SelectField } from "@/components/ui/form/select-field";
import type { Holding } from "./holding-form";

export function CloseHoldingDialog({
  open,
  onClose,
  holding,
  year,
  years,
}: {
  open: boolean;
  onClose: () => void;
  holding: Holding;
  year: number;
  years: number[];
}) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const schema = useMemo(() => z.object({ year: z.string().min(1) }), []);

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={`${t.investments.closeHolding} · ${holding.instrument}`}
      schema={schema}
      defaultValues={{ year: String(year) }}
      onSubmit={(values) =>
        startTransition(async () => {
          await closeHolding(holding.id, Number(values.year));
          toast.success(t.common.save);
          onClose();
        })
      }
      pending={pending}
    >
      <SelectField
        name="year"
        label={t.common.year}
        options={years.map((y) => ({ value: String(y), label: String(y) }))}
      />
    </FormDialog>
  );
}
