import type { ReportMessageAccess } from "./link-message-models";

/** 리포트 유형(학기 초·중간·마무리). 학기 피드백 단계와 같은 값이다. */
export type ReportNoticePhase = "BEGINNING" | "MIDDLE" | "ENDING";
export type ReportOverviewStatus = "NOT_STARTED" | "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "REVIEWED" | "PUBLISHED";
/** 현재 공개본에 보낸 가장 최근 보호자 안내의 상태. 대체 발송이 있으면 대체 기준이다. */
export type ReportNoticeStatus = "PENDING" | "SENDING" | "SENT" | "FAILED" | "UNKNOWN" | "CANCELED";

export type ReportNoticeRow = {
  enrollmentId: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  courseName: string;
  reportId: string | null;
  status: ReportOverviewStatus;
  /** 현재 공개본이 있는지. 재공개 중인 작성본은 status가 DRAFT여도 true일 수 있다. */
  published: boolean;
  /** 대기·발송 중·접수·결과 불명 안내가 있으면 true. 반 전체 보내기는 이 수강을 건너뛴다. */
  notified: boolean;
  noticeStatus: ReportNoticeStatus | null;
  noticedAt: string | null;
};

export type ReportNoticeBatchInput = { semesterId: string; phase: ReportNoticePhase; classId: string; idempotencyKey: string; linkExpiresAt: string | null };
/** QUEUED의 `linkMessage`는 이번(또는 같은 키의 이전) 요청으로 만든 안내의 현재 상태다. 같은 키 재요청에서는 이미 실패·불명일 수 있다. */
export type ReportNoticeBatchMessage = { status: "PENDING" | "SENDING" | "SENT" | "FAILED" | "UNKNOWN" | "CANCELED"; failureReason: string | null };
export type ReportNoticeBatchItem = { enrollmentId: string; studentName: string; result: "QUEUED" | "ALREADY_NOTIFIED" | "NOT_PUBLISHED" | "FAILED"; errorCode: string | null; errorMessage: string | null; linkMessage: ReportNoticeBatchMessage | null };
/** 작성 현황 조회 결과. `complete`가 false면 서버 total보다 적게 읽은 목록이라 반 전체 보내기 확인에 쓰지 않는다. */
export type ReportNoticeRows = { rows: ReportNoticeRow[]; complete: boolean };
export type ReportNoticeBatchResult = { queued: number; alreadyNotified: number; notPublished: number; failed: number; items: ReportNoticeBatchItem[] };

export type ReportNoticeAccess = {
  overview: (semesterId: string, phase: ReportNoticePhase, options?: { classId?: string; signal?: AbortSignal }) => Promise<ReportNoticeRows>;
  sendBatch: (input: ReportNoticeBatchInput) => Promise<ReportNoticeBatchResult>;
  /** 학생 한 명에게 보내기. 유형별 경로를 쓰도록 유형을 묶은 접근자를 돌려준다. */
  messages: (phase: ReportNoticePhase) => ReportMessageAccess;
};

export const reportNoticePhases: readonly { value: ReportNoticePhase; label: string }[] = [
  { value: "BEGINNING", label: "학기 초" },
  { value: "MIDDLE", label: "학기 중간" },
  { value: "ENDING", label: "학기 마무리" },
];

/** 캠퍼스 설정에서 문구를 바꾸지 않았을 때 서버가 쓰는 기본 안내 문구(백엔드 CAMPUS_SETTINGS_API 리포트 안내 문구). */
export const defaultReportNoticeTemplate = "[{{campus}}] {{guardian}}님, {{student}} 학생의 {{semester}} 학습 리포트가 공개되었습니다.\n{{link}}";
