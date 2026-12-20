import type { LevelUpProgress } from "./level-up";
export const curriculumNodeIds = ["intro", "ais1", "ais2", "pas1", "pas2", "pas3", "m4", "m5", "koai1", "koai2", "dataproj"] as const;
export type CurriculumNodeId = typeof curriculumNodeIds[number];
export const curriculumLaneIds = ["common", "aistudio", "python", "maker", "data"] as const;
export type CurriculumLaneId = typeof curriculumLaneIds[number];
export type CurriculumPoint = [string, string];
export type CurriculumStage = { name: string; illus: string | null; image: string | null; topics: string[]; goals: CurriculumPoint[]; note: string | null };
export type CurriculumCourse = {
  id: CurriculumNodeId; title: string; subtitle: string | null; lines: string[]; summary: string;
  details: string[] | null; tools: { key: string; name: string; image: string | null }[] | null;
  stages: CurriculumStage[] | null; shared: string | null; curriculum: string | null;
  topics: string[] | null; pointsTitle: string | null; pointsStart: number | null;
  points: CurriculumPoint[] | null; note: string | null; levelUp: string[]; classLabel: string; competitions: string[];
};
export type CurriculumContent = {
  courses: CurriculumCourse[];
  lanes: Record<CurriculumLaneId, { name: string; desc: string }>;
  shared: Record<string, { title: string; lead: string; points: CurriculumPoint[] }>;
  competitions: Record<string, { name: string; when: string; note: string }>;
  footnote: string; contactNote: string;
};
export type CurriculumSide = "top" | "right" | "bottom" | "left";
export type CurriculumLayout = {
  nodes: { id: CurriculumNodeId; lane: CurriculumLaneId; col: number; row: number; mpos: [number, number] }[];
  arrows: { from: CurriculumNodeId; to: CurriculumNodeId; fromSide: CurriculumSide; toSide: CurriculumSide; dashed: boolean; label: string | null }[];
  mobileLanes: { lane: CurriculumLaneId; col: number; row: number }[];
};
export type CurriculumBinding = { nodeId: CurriculumNodeId; courseIds: string[]; contestIds: string[] };
export type CurriculumBoard = { revision: number; content: CurriculumContent; layout: CurriculumLayout };
export type CurriculumDraft = CurriculumBoard & { publishedRevision: number | null; bindings: CurriculumBinding[] };
export type CurriculumLinkedContest = { nodeId: CurriculumNodeId; contestId: string; name: string; summary: string; officialUrl: string };
export type CurriculumPublished = CurriculumBoard & { linkedContests: CurriculumLinkedContest[] };
export type CurriculumPlacementState = { currentNodeId: CurriculumNodeId | null; currentStageIndex: number | null; nextNodeId: CurriculumNodeId | null; completedNodeIds: CurriculumNodeId[] };
export type CurriculumPlacementInput = CurriculumPlacementState & { revision: number };
export type CurriculumPosition = CurriculumPlacementInput & { enrolledNodeIds?: CurriculumNodeId[] };
export type CurriculumPlacement = CurriculumPosition & {
  levelUp?: LevelUpProgress | null; studentId: string; legacyCurrentStageId: string | null;
  history: { revision: number; previous: CurriculumPlacementState; current: CurriculumPlacementState; changedAt: string }[];
};
export type CurriculumAudit = { id: string; action: string; revision: number; previousPublishedRevision: number | null; actorAccountId: string; changedAt: string };
export type CurriculumSchedule = {
  nodeId: CurriculumNodeId; courseId: string; courseName: string; semesterId: string;
  startsOn: string; endsOn: string | null; dayOfWeek: string; startTime: string; durationMinutes: number; timezone: string;
};
export type CurriculumSaveInput = Pick<CurriculumDraft, "revision" | "content" | "bindings">;
export type CurriculumBatchInput = { studentId: string; placement: CurriculumPlacementInput }[];

export function placementInput(placement: CurriculumPlacement): CurriculumPlacementInput {
  const { revision, currentNodeId, currentStageIndex, nextNodeId, completedNodeIds } = placement;
  return { revision, currentNodeId, currentStageIndex, nextNodeId, completedNodeIds };
}
