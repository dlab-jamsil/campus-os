import type { ReportPhase } from "../report-template/models";
import type { PortalReportStatus } from "./models";
import type { ReportNoticeRow, ReportOverviewStatus } from "./notice-models";

/** 작성 현황 한 줄(BE #533). 안내 필드는 리포트 안내 화면과 같은 기준이다. */
export type ReportProgressRow = ReportNoticeRow & {
  dueDate: string | null;
  version: number | null;
  authorName: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  updatedAt: string | null;
};
/** status 필터와 페이지를 적용하기 전 상태별 개수. 서버가 계산한 값을 그대로 보여 준다. */
export type ReportProgressCounts = Record<ReportOverviewStatus, number>;
export type ReportProgress = { rows: ReportProgressRow[]; counts: ReportProgressCounts; total: number; complete: boolean };
export type ReportProgressQuery = { semesterId: string; phase: ReportPhase; classId?: string; signal?: AbortSignal };

export type BatchDraftInput = { semesterId: string; phase: ReportPhase; classId: string };
export type BatchDraftResult = { created: number; existing: number };

export const reportEventActions = ["CREATED", "SAVED", "METRICS_REFRESHED", "SUBMITTED", "CHANGES_REQUESTED", "REVIEWED", "PUBLISHED"] as const;
export type ReportEventAction = typeof reportEventActions[number];
/** 감사 이력 한 건. 행위자는 당시 표시 이름만 온다(계정 ID 없음). */
export type ReportEvent = { id: string; action: ReportEventAction; actorName: string; reportVersion: number; fromStatus: PortalReportStatus | null; toStatus: PortalReportStatus | null; comment: string | null; createdAt: string };

export type ReviewDecision = { decision: "APPROVE" } | { decision: "REQUEST_CHANGES"; comment: string };

export type ReviewPolicy = { version: number; phases: { phase: ReportPhase; reviewRequired: boolean }[]; updatedByName: string | null; updatedAt: string | null };

/** 작성 현황·일괄 초안·검토 설정. 서버가 담당 반·FEEDBACK_WRITE·관리자 권한을 다시 확인한다. */
export type ReportReviewAccess = {
  progress: (query: ReportProgressQuery) => Promise<ReportProgress>;
  batchDrafts: (input: BatchDraftInput) => Promise<BatchDraftResult>;
  policy: () => Promise<ReviewPolicy>;
  savePolicy: (version: number, phases: ReviewPolicy["phases"]) => Promise<ReviewPolicy>;
};

export const reportProgressStatusLabels: Record<ReportOverviewStatus, string> = {
  NOT_STARTED: "작성 전", DRAFT: "작성 중", SUBMITTED: "검토 요청됨", CHANGES_REQUESTED: "반려됨", REVIEWED: "검토 완료", PUBLISHED: "공개됨",
};
export const reportEventLabels: Record<ReportEventAction, string> = {
  CREATED: "초안 만듦", SAVED: "저장", METRICS_REFRESHED: "자동 제안값 다시 계산", SUBMITTED: "검토 요청", CHANGES_REQUESTED: "반려", REVIEWED: "승인", PUBLISHED: "공개",
};
