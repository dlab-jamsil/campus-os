import type { ParentReportAttendance } from "../parent/models";
import type { ReportMetric, ReportPhase, ReportTemplateSchema, ReportTemplateSection } from "../report-template/models";

/**
 * Template-based report body (contentSchema 2, BE #529) as the instructor editor sees it.
 * Unlike the parent projection it carries automatic suggestions, evidence and override reasons.
 */
export type ReportAuto = { value: number; basis: string[] };
export type ReportRatio = { numerator: number; denominator: number };
export type ReportCandidate = { id: string; title: string; date: string | null; detail: string | null };
export type ReportRubricLevel = { level: number; label: string; descriptor: string };
export type ReportGoal = { goalKey: string; title: string; description: string; levels: number; rubric: ReportRubricLevel[]; weight: number };
export type ReportPeriod = { from: string; through: string };

export type ReportMetricsSnapshot = {
  from: string;
  through: string;
  computedAt: string | null;
  attendance: ParentReportAttendance | null;
  lessonProgress: ReportRatio | null;
  lessonAccuracy: ReportRatio | null;
  assessment: { attempts: number; averagePercent: number | null } | null;
  works: ReportCandidate[];
  workCount: number;
  certifications: ReportCandidate[];
  contests: ReportCandidate[];
};

export type ReportAttainmentDraft = { scale: "RUBRIC" | "PERCENT"; passLevel: number | null; passedGoals: number | null; scoredGoals: number; totalGoals: number; rate: number | null };

/** `reason` is "" when empty so inputs stay controlled; the serializer sends null. */
export type GoalScoreItem = { goalKey: string; value: number | null; reason: string; comment: string; auto: ReportAuto | null };
export type MetricItem = { metric: ReportMetric; value: number | null; reason: string; auto: ReportAuto | null };
export type StrengthItem = { goalKey: string | null; text: string };
export type ImprovementItem = { goalKey: string | null; issue: string; remedy: string };
export type ExtraAchievement = { title: string; description: string };

type Block<T extends string, V> = { key: string; type: T; hidden: boolean; value: V };
export type EditorBlock =
  | Block<"TEXT" | "INTERNAL_NOTE", { text: string }>
  | Block<"CLASS_INTRO", { text: string; source: "CLASS_PLAN" | "CUSTOM" | null }>
  | Block<"GOAL_LIST", { studentNote: string; goals: { goalKey: string; title: string; description: string }[] }>
  | Block<"GOAL_SCORES", { items: GoalScoreItem[]; attainment: ReportAttainmentDraft | null }>
  | Block<"METRICS", { items: MetricItem[] }>
  | Block<"STRENGTHS", { items: StrengthItem[] }>
  | Block<"IMPROVEMENTS", { items: ImprovementItem[] }>
  | Block<"ACHIEVEMENTS", { works: string[]; certifications: string[]; contests: string[]; extra: ExtraAchievement[] }>
  | Block<"ATTENDANCE", Record<string, never>>
  /** A block type this app does not know. Its wire value is sent back unchanged. */
  | Block<"UNKNOWN", { raw: Record<string, unknown> }>;
export type EditorBlockType = EditorBlock["type"];
export type BlockOf<T extends EditorBlockType> = Extract<EditorBlock, { type: T }>;

export type ReportDocument = {
  templateId: string;
  templateVersionId: string;
  templateName: string;
  templateRevision: number;
  templateSchema: ReportTemplateSchema;
  goalPlanRevision: number | null;
  goalPlanIntro: string;
  goals: ReportGoal[];
  period: ReportPeriod | null;
  metrics: ReportMetricsSnapshot | null;
  blocks: EditorBlock[];
};

/** Where a server validation message points, parsed from `blocks[2].value.items[0].remedy: ...`. */
export type ReportFieldError = { blockIndex: number | null; field: string; message: string; scope: "block" | "period" | "report" };

/**
 * What the block editor hands to the per-block assistant slot. The page composes the assistant,
 * so the editor never imports it; `apply` only changes the unsaved draft and saving stays explicit.
 */
export type ReportAssistSlot = {
  block: EditorBlock;
  section: ReportTemplateSection | undefined;
  label: string;
  scope: { enrollmentId: string; semesterId: string; phase: ReportPhase };
  disabled: boolean;
  /** Server version of the report. It changes only when a save, refresh, publish or conflict choice succeeds. */
  version: number;
  apply: (next: EditorBlock) => void;
};
