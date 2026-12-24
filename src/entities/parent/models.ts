import type { ReportSections } from "../portal-report/models";
import type { CurriculumPosition } from "../curriculum/models";
import type { ParentReportBlockContent } from "./report-block-models";

export type ParentPage<T> = { items: T[]; total: number; page: number; size: number };
export type ParentReportPhase = "BEGINNING" | "MIDDLE" | "ENDING";
export type ParentReportPlan = { semesterId: string; semesterName: string; courseId: string; courseName: string; phase: ParentReportPhase; dueDate: string | null };
export type ParentReport = Omit<ParentReportPlan, "dueDate"> & { id: string; authorName: string; body: string; sharedAt: string; kind: "REPORT" | "LEGACY_FEEDBACK"; sections: ReportSections | null; attendanceSummary: ParentReportAttendance | null; approvedWorks: ParentWork[]; publisherName: string | null; blockContent?: ParentReportBlockContent };
export type ParentAttendance = { id: string; courseName: string; sessionNumber: number; date: string; startsAt: string; status: "PRESENT" | "LATE" | "ABSENT" | "NOT_ARRIVED" };
export type ParentMakeup = { id: string; courseName: string; absentSessionNumber: number; absentDate: string; status: "REQUESTED" | "SCHEDULED" | "COMPLETED" | "SKIPPED"; scheduledAt: string | null; completedAt: string | null; replacementCourseName: string | null };
export type ParentScheduleEntry = { key: string; kind: "REGULAR" | "MAKEUP" | "TEST"; timeMeaning: "START" | "AVAILABLE_FROM" | "DUE_AT"; title: string; startsAt: string; endsAt: string | null; room: string | null; status: string; absentDate: string | null };
export type ParentWork = { id: string; courseId: string; courseName: string; title: string; description: string; tool: "SCRATCH" | "ENTRY" | "TURTLE" | "PYGAME" | "STREAMLIT" | "TKINTER" | "PYQT" | "OTHER"; sourceUrl: string | null; mediaType: "NONE" | "IMAGE" | "VIDEO"; mediaUrl: string | null; mediaAltText: string | null; featured: boolean; publicComment: string | null; publishedAt: string };
export type ParentSummary = {
  studentName: string; campusName: string; timezone: string; latestReport: ParentReport | null; nextReport: ParentReportPlan | null;
  attendance: { total: number; present: number; late: number; absent: number; unconfirmed: number };
  nextClass: { courseName: string; date: string; startsAt: string; endsAt: string; room: string | null; instructorName: string | null } | null;
  scheduledMakeups: number; requestedMakeups: number;
};
export type ParentCurriculum = { campusId: string; position: CurriculumPosition };
export type ParentLink = { id: string; studentId: string; guardianRelationId: string; status: "ACTIVE" | "LOCKED" | "EXPIRED" | "REVOKED"; expiresAt: string; failedAttempts: number; lastVerifiedAt: string | null; version: number };
export type ParentStudentLink = { studentId: string; studentName: string; link: ParentLink | null };
export type ParentLinkIssue = { idempotencyKey: string; studentId: string; guardianRelationId: string; expiresAt: string };
export type ParentLinkIssued = { linkId: string; deliveryId: string; status: string };
export type ParentLinkAudit = { id: string; actorAccountId: string | null; action: string; occurredAt: string };
export type ParentCredentials = { code?: string; phoneLast4: string; remember?: boolean; deviceId?: string };
export type ParentChallenge = { challengeToken: string; expiresAt: string };
export type ParentSession = { sessionToken: string; expiresAt: string };

export type ParentMakeupCandidate = { slotKey?: string; replacedDate?: string; sessionId: number; className: string; instructorName: string; date: string; startsAt: string; endsAt: string; room: string | null; past: boolean; excluded: boolean };
export type ParentMakeupCandidates = { contactRequested?: boolean; makeupId: number; version: number; timezone: string; from: string; through: string; state: "PREPARING" | "SHARED" | "CLOSED"; message: string | null; items: ParentMakeupCandidate[] };

export type ParentReportAttendance = { from: string; through: string; total: number; present: number; late: number; absent: number; unconfirmed: number; scheduledMakeups: number; completedMakeups: number; entries: { date: string; sessionNumber: number; status: "PRESENT" | "LATE" | "ABSENT" | "NOT_ARRIVED"; makeupStatus: "SCHEDULED" | "COMPLETED" | null }[] };
