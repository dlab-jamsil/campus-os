import type { ReportMessageAccess } from "./link-message-models";
import type { PortfolioWork } from "../portfolio/model";

export type ReportSections = { learning: string; growth: string; nextGoal: string };
export type ReportContent = { sections: ReportSections; attendanceReference: { from: string; through: string } | null; approvedWorkIds: string[] };
export type PortalReport = { id: string; enrollmentId: string; semesterId: string; phase: "ENDING"; content: ReportContent; status: "DRAFT" | "REVIEWED" | "PUBLISHED"; version: number; authorName: string; reviewedAt: string | null; published: boolean; publishedAt: string | null };
export type ReportScope = { enrollmentId: string; semesterId: string; studentId: string };
export type FeedbackSource = { phase: "BEGINNING" | "MIDDLE" | "ENDING"; body: string; version: number };
export type PortalReportAccess = {
  messages: ReportMessageAccess;
  load: (scope: ReportScope) => Promise<PortalReport | null>;
  works: (scope: ReportScope) => Promise<PortfolioWork[]>;
  sources: (scope: ReportScope) => Promise<FeedbackSource[]>;
  save: (scope: ReportScope, content: ReportContent, version: number | null) => Promise<PortalReport>;
  act: (scope: ReportScope, action: "review" | "publish", expectedVersion: number) => Promise<PortalReport>;
};
export const reportSectionLabels = { learning: "학습", growth: "성장", nextGoal: "다음 방향" } as const;
