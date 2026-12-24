export const reportPhases = ["BEGINNING", "MIDDLE", "ENDING"] as const;
export type ReportPhase = typeof reportPhases[number];

export const reportBlockTypes = [
  "TEXT", "CLASS_INTRO", "GOAL_LIST", "GOAL_SCORES", "METRICS",
  "STRENGTHS", "IMPROVEMENTS", "ACHIEVEMENTS", "ATTENDANCE", "INTERNAL_NOTE",
] as const;
export type ReportBlockType = typeof reportBlockTypes[number];

export const reportMetrics = ["ATTENDANCE", "LESSON_PROGRESS", "LESSON_ACCURACY", "ASSESSMENT_SCORE", "WORK_COUNT"] as const;
export type ReportMetric = typeof reportMetrics[number];

export const reportAchievementKinds = ["WORK", "CERTIFICATION", "CONTEST", "EXTRA"] as const;
export type ReportAchievementKind = typeof reportAchievementKinds[number];

export type ReportScoreScale = "RUBRIC" | "PERCENT";

/** Every option a block type may carry. The serializer sends only the options its type accepts. */
export type ReportBlockConfig = {
  maxLength?: number;
  placeholder?: string;
  allowStudentNote?: boolean;
  scale?: ReportScoreScale;
  passLevel?: number;
  showAuto?: boolean;
  metrics?: ReportMetric[];
  min?: number;
  max?: number;
  allowedKinds?: ReportAchievementKind[];
};

export type ReportTemplateSection = {
  key: string;
  /** null when a newer server sends a block type this app does not know yet. */
  type: ReportBlockType | null;
  label: string;
  help: string;
  required: boolean;
  parentVisible: boolean;
  config: ReportBlockConfig;
  /** Original wire object for an unknown type so saving does not drop it. */
  raw?: Record<string, unknown>;
};

export type ReportTemplateSchema = { sections: ReportTemplateSection[] };

export type ReportTemplateRevisionStatus = "DRAFT" | "PUBLISHED" | "RETIRED";

export type ReportTemplateSummary = {
  id: string;
  phase: ReportPhase;
  name: string;
  archived: boolean;
  version: number;
  publishedRevision: number | null;
  draftRevision: number | null;
};

export type ReportTemplateRevision = {
  id: string;
  revision: number;
  status: ReportTemplateRevisionStatus;
  schema: ReportTemplateSchema;
  createdAt: string | null;
  publishedAt: string | null;
};

export type ReportTemplateDetail = {
  template: ReportTemplateSummary;
  /** Newest first. */
  versions: ReportTemplateRevision[];
};

export type ReportTemplateBinding = { phase: ReportPhase; courseId: string | null; templateId: string };
export type ReportTemplateBindings = { version: number; bindings: ReportTemplateBinding[] };
