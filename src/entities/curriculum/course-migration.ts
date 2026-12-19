import type { CourseDefinition } from "../models";
import type { CurriculumDraft, CurriculumNodeId, CurriculumLaneId } from "./models";

type Match = { nodeId: CurriculumNodeId; courseId: string; title: string };
const key = (name: string) => name.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");

// Never infer identity from a partial name, course code or the order of old stages.
export function migrationPlan(draft: CurriculumDraft, courses: CourseDefinition[]) {
  return planMatches(draft.content.courses, draft.bindings, courses);
}

type NodeTitle = { id: CurriculumNodeId; title: string };
type Link = { nodeId: CurriculumNodeId; courseIds: string[] };

function planMatches(nodes: NodeTitle[], bindings: Link[], courses: CourseDefinition[]) {
  const linked = new Set(bindings.flatMap(binding => binding.courseIds));
  const matches: Match[] = [];
  const unresolved: CurriculumNodeId[] = [];
  for (const node of nodes) {
    if (bindings.some(item => item.nodeId === node.id && item.courseIds.length)) continue;
    const title = key(node.title);
    const candidates = courses.filter(course => key(course.name) === title);
    const unique = title && nodes.filter(item => key(item.title) === title).length === 1;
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

// The server supplies the fixed v12 layout for every published revision.
const lanes: Record<CurriculumNodeId, CurriculumLaneId> = {
  intro: "common", ais1: "aistudio", ais2: "aistudio", pas1: "python", pas2: "python", pas3: "python",
  m4: "maker", m5: "maker", koai1: "data", koai2: "data", dataproj: "data",
};

// This fallback only colors timetable cards. It never creates course bindings.
function legacyLane(course: CourseDefinition): CurriculumLaneId | undefined {
  const name = key(course.name);
  if (/^(?:(?:python|파이썬)\s*)?(?:koai\b|data\b|데이터)/.test(name)) return "data";
  if (/^(?:레고|lego\b|메이커|로봇)/.test(name)) return "maker";
  if (/^ai(?:\s*studio\b|$)/.test(name)) return "aistudio";
  if (/^(?:code\s*속성|자격증\s*프로젝트)$/.test(name)) return "python";
  if (course.category === "Python" || /^(?:python\b|파이썬)/.test(name)) return "python";
  if (course.category === "블록코딩") return "common";
}

export function boardCourseLanes(board: (Link & { title: string })[], courses: CourseDefinition[]) {
  const result: Record<string, CurriculumLaneId> = {};
  for (const node of board) for (const id of node.courseIds) result[id] = lanes[node.nodeId];
  // A unique name can supply a visual default without changing enrollment or publishing a binding.
  const { matches } = planMatches(board.map(node => ({ id: node.nodeId, title: node.title })), board, courses);
  for (const match of matches) result[match.courseId] = lanes[match.nodeId];
  const available = new Set(board.map(node => lanes[node.nodeId]));
  const titles = new Set(board.map(node => key(node.title)));
  for (const course of courses) {
    if (result[course.id] || course.status !== "운영 중" || titles.has(key(course.name))) continue;
    const lane = legacyLane(course);
    if (lane && available.has(lane)) result[course.id] = lane;
  }
  return result;
}
