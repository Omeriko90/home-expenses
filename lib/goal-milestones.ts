export type MilestoneRowInput = { id?: string | null; title: string };

export function diffMilestones(
  existing: { id: string; title: string }[],
  input: MilestoneRowInput[],
): {
  toDelete: string[];
  toUpdate: { id: string; title: string }[];
  toCreate: { title: string }[];
} {
  const byId = new Map(existing.map((m) => [m.id, m]));
  const inputIds = new Set(
    input.map((m) => m.id).filter((id): id is string => !!id && byId.has(id)),
  );
  const toDelete = existing
    .filter((m) => !inputIds.has(m.id))
    .map((m) => m.id);
  const toUpdate = input
    .filter(
      (m): m is { id: string; title: string } =>
        !!m.id && byId.has(m.id) && byId.get(m.id)!.title !== m.title.trim(),
    )
    .map((m) => ({ id: m.id, title: m.title.trim() }));
  const toCreate = input
    .filter((m) => !m.id && m.title.trim())
    .map((m) => ({ title: m.title.trim() }));
  return { toDelete, toUpdate, toCreate };
}
