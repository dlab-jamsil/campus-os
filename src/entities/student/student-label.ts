// Use only roster-visible context. IDs are for matching, never for display.
export function studentLabels<T>(rows: T[], describe: (row: T) => {
  id?: string; name: string; grade: string | null; context: string;
}) {
  type Group = { order: Map<string, number>; contexts: Map<string, Set<string>> };
  const groups = new Map<string, Group>();
  for (const row of rows) {
    const { id, name, grade, context } = describe(row);
    if (!id) continue;
    const key = JSON.stringify([name.trim(), grade?.trim()]);
    const group = groups.get(key) ?? { order: new Map(), contexts: new Map() };
    groups.set(key, group);
    if (!group.order.has(id)) group.order.set(id, group.order.size + 1);
    const students = group.contexts.get(context) ?? new Set<string>();
    students.add(id);
    group.contexts.set(context, students);
  }
  return (row: T) => {
    const { id, name, grade, context } = describe(row);
    const group = groups.get(JSON.stringify([name.trim(), grade?.trim()]));
    if (!id || !group || group.order.size < 2 || !group.order.has(id)) return name;
    const hint = context && group.contexts.get(context)?.size === 1 ? context : `동명이인 ${group.order.get(id)}번`;
    return `${name} (${hint})`;
  };
}
