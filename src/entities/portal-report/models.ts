import type { LearningEvidence } from "../feedback/api/learning-evidence";
import type { ReportMessageAccess } from "./link-message-models";
import type { PortfolioWork } from "../portfolio/model";
import type { ReportPhase } from "../report-template/models";
import type { EditorBlock, ReportDocument, ReportPeriod } from "./block-models";
import type { ReportEvent, ReviewDecision } from "./review-models";

export type ReportSections = { learning: string; growth: string; nextGoal: string };
export type ReportContent = { sections: ReportSections; attendanceReference: { from: string; through: string } | null; approvedWorkIds: string[] };
export const portalReportStatuses = ["DRAFT", "SUBMITTED", "CHANGES_REQUESTED", "REVIEWED", "PUBLISHED"] as const;
export type PortalReportStatus = typeof portalReportStatuses[number];
type ReportBase = { id: string; enrollmentId: string; semesterId: string; phase: ReportPhase; status: PortalReportStatus; version: number; authorName: string; reviewedAt: string | null; published: boolean; publishedAt: string | null; submittedAt: string | null; reviewComment: string | null; reviewRequired: boolean };
/** contentSchema 1 keeps the three fixed sections; 2 is the template-based block document (BE #529). */
export type PortalReport = ReportBase & ({ contentSchema: 1; content: ReportContent; document: null } | { contentSchema: 2; content: null; document: ReportDocument });
export type SectionReport = Extract<PortalReport, { contentSchema: 1 }>;
export type BlockReport = Extract<PortalReport, { contentSchema: 2 }>;
export type ReportScope = { enrollmentId: string; semesterId: string; studentId: string; phase: ReportPhase };
export type FeedbackSource = { phase: "BEGINNING" | "MIDDLE" | "ENDING"; body: string; version: number };
export type PortalReportAccess = {
  messages: ReportMessageAccess;
  load: (scope: ReportScope) => Promise<PortalReport | null>;
  works: (scope: ReportScope) => Promise<PortfolioWork[]>;
  learningEvidence: (enrollmentId: string, semesterId: string, signal: AbortSignal) => Promise<LearningEvidence[]>;
  sources: (scope: ReportScope) => Promise<FeedbackSource[]>;
  save: (scope: ReportScope, content: ReportContent, version: number | null) => Promise<PortalReport>;
  act: (scope: ReportScope, action: "review" | "publish", expectedVersion: number) => Promise<PortalReport>;
  /** Creates the template-based draft, or returns the existing report of either schema. */
  draft: (scope: ReportScope) => Promise<PortalReport>;
  saveBlocks: (scope: ReportScope, blocks: EditorBlock[], version: number) => Promise<PortalReport>;
  refreshMetrics: (scope: ReportScope, period: ReportPeriod, expectedVersion: number) => Promise<PortalReport>;
  /** DRAFT → SUBMITTED (BE #533). */
  submit: (scope: ReportScope, expectedVersion: number) => Promise<PortalReport>;
  /** Admin approval, or a rejection that needs a reason. */
  review: (scope: ReportScope, expectedVersion: number, decision: ReviewDecision) => Promise<PortalReport>;
  events: (scope: ReportScope) => Promise<ReportEvent[]>;
};
/** Same names as the feedback phase tabs, because both views share one phase selector. */
export const portalReportPhaseLabels: Record<ReportPhase, string> = { BEGINNING: "학기 초", MIDDLE: "학기 중", ENDING: "학기 마무리" };
export const reportSectionLabels = { learning: "학습", growth: "성장", nextGoal: "다음 방향" } as const;
