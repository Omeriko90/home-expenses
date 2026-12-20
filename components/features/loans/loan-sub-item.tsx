"use client";

import { EditDeleteActions } from "@/components/shared/edit-delete-actions";

export function LoanSubItem({
  title,
  meta,
  onEdit,
  onDelete,
}: {
  title: string;
  meta?: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex-1 text-sm tnum">
        {title}
        {meta && ` · ${meta}`}
      </span>
      <EditDeleteActions onEdit={onEdit} onDelete={onDelete} />
    </div>
  );
}
