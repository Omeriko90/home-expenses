"use client";

import { get, useFieldArray, useFormContext, type FieldError } from "react-hook-form";
import { Plus, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IconButton } from "@/components/shared/icon-button";

export function MilestonesField() {
  const { t } = useI18n();
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext();
  const { fields, append, remove } = useFieldArray({ control, name: "milestones" });
  const error = get(errors, "milestones") as FieldError | undefined;

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{t.goals.milestone}</span>
      {fields.map((field, i) => (
        <div key={field.id} className="flex items-center gap-2">
          <Input
            {...register(`milestones.${i}.title`)}
            placeholder={t.goals.milestone}
            aria-invalid={!!error}
          />
          <IconButton
            label={t.common.delete}
            onClick={() => remove(i)}
            disabled={fields.length === 1}
          >
            <X />
          </IconButton>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        className="self-start"
        onClick={() => append({ title: "" })}
      >
        <Plus /> {t.goals.addMilestone}
      </Button>
      {error?.message && (
        <p className="text-xs text-danger">{error.message}</p>
      )}
    </div>
  );
}
