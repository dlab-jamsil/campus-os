import type { ParentReportAttendance } from "./models";

/**
 * Template-based (schemaVersion 2) report blocks from the parent API (BE #534/#535).
 * Only parent-visible, instructor-confirmed values reach this model; the server already
 * removes internal notes, automatic suggestions, evidence and reasons.
 */
export const parentReportBlockTypes = ["TEXT", "CLASS_INTRO", "GOAL_LIST", "GOAL_SCORES", "METRICS", "STRENGTHS", "IMPROVEMENTS", "ACHIEVEMENTS", "ATTENDANCE"] as const;
export type ParentReportBlockType = typeof parentReportBlockTypes[number];
export const parentReportMetrics = ["ATTENDANCE", "LESSON_PROGRESS", "LESSON_ACCURACY", "ASSESSMENT_SCORE", "WORK_COUNT"] as const;
export type ParentReportMetric = typeof parentReportMetrics[number];

/** Attainment computed by the server at publication. The client never recomputes it. */
export type ParentReportAttainment = { scale: "RUBRIC" | "PERCENT"; passLevel: number | null; passedGoals: number | null; scoredGoals: number; totalGoals: number; rate: number | null };
/** `value`, `levelLabel`, `rate` and `passed` are null while a goal is not yet assessed. */
export type ParentReportGoalScore = { goalKey: string; title: string; levels: number; value: number | null; levelLabel: string | null; comment: string; rate: number | null; passed: boolean | null };
export type ParentReportGoal = { goalKey: string; title: string; description: string | null };
export type ParentReportAchievementRecord = { id: string; title: string; date: string | null; detail: string | null };

type Block<T extends ParentReportBlockType, V> = { key: string; label: string; type: T; value: V };
export type ParentReportBlock =
  | Block<"TEXT" | "CLASS_INTRO", { text: string }>
  | Block<"GOAL_LIST", { goals: ParentReportGoal[]; studentNote: string | null }>
  | Block<"GOAL_SCORES", { items: ParentReportGoalScore[]; attainment: ParentReportAttainment }>
  | Block<"METRICS", { items: { metric: ParentReportMetric; value: number }[] }>
  | Block<"STRENGTHS", { items: { goalKey: string | null; goalTitle: string | null; text: string }[] }>
  | Block<"IMPROVEMENTS", { items: { goalKey: string | null; goalTitle: string | null; issue: string; remedy: string }[] }>
  | Block<"ACHIEVEMENTS", { workIds: string[]; certifications: ParentReportAchievementRecord[]; contests: ParentReportAchievementRecord[]; extra: { title: string; description: string | null }[] }>
  | Block<"ATTENDANCE", { summary: ParentReportAttendance }>;

/** Present only on schemaVersion 2 reports. Absent means the existing sections/legacy format. */
export type ParentReportBlockContent = { schemaVersion: number; templateName: string; templateRevision: number; blocks: ParentReportBlock[]; attainment: ParentReportAttainment | null };
