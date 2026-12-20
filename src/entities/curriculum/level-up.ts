import type { CurriculumNodeId } from "./models";
export type LevelUpInput = { nodeId: CurriculumNodeId; nextNodeId: CurriculumNodeId | null; description: string; minCompletedLessonCount: number | null; minDiagnosticScorePercent: number | null };
export type LevelUpCondition = LevelUpInput & { version: number; updatedAt: string };
export type LevelUpProgress = { condition: LevelUpCondition; completedLessonCount: number | null; completedLessonMet: boolean | null; bestDiagnosticScorePercent: number | null; diagnosticScoreMet: boolean | null; quantitativeMet: boolean | null };
export type PlacementSummaryFilter = { node?: string; page?: string; keyword?: string; status?: string; grade?: string; instructorId?: string; stageId?: string };
export type PlacementSummary = { members: { id: string; name: string; grade: string }[]; studentCount: number; unplacedCount: number; nodes: { nodeId: CurriculumNodeId; studentCount: number }[] };
