import type { CourseDefinition } from "../models";
import type { CurriculumDraft, CurriculumNodeId } from "./models";

type Match = { nodeId: CurriculumNodeId; courseId: string; title: string };
const key = (name: string) => name.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");

// Never infer identity from a partial name, course code or the order of old stages.
export function migrationPlan(draft: CurriculumDraft, courses: CourseDefinition[]) {
  const linked = new Set(draft.bindings.flatMap(binding => binding.courseIds));
  const matches: Match[] = [];
  const unresolved: CurriculumNodeId[] = [];
  for (const node of draft.content.courses) {
    if (draft.bindings.some(item => item.nodeId === node.id && item.courseIds.length)) continue;
    const title = key(node.title);
    const candidates = courses.filter(course => key(course.name) === title);
    const unique = title && draft.content.courses.filter(item => key(item.title) === title).length === 1;
    if (!unique || candidates.length !== 1 || candidates[0].status !== "운영 중" || linked.has(candidates[0].id)) {
      unresolved.push(node.id);
      continue;
    }
    matches.push({ nodeId: node.id, courseId: candidates[0].id, title: node.title });
  }
  return { matches, unresolved };
}

export function applyMatches(draft: CurriculumDraft, matches: Match[]): CurriculumDraft {
  const bindings = [...draft.bindings];
  for (const { nodeId, courseId } of matches) {
    const index = bindings.findIndex(item => item.nodeId === nodeId);
    if (bindings.some(item => item.courseIds.includes(courseId)) || bindings[index]?.courseIds.length) continue;
    const next = { nodeId, courseIds: [courseId], contestIds: bindings[index]?.contestIds ?? [] };
    if (index === -1) bindings.push(next);
    else bindings[index] = next;
  }
  return { ...draft, bindings };
}
