import type { ReportNoticeBatchItem, ReportNoticeRow } from "./notice-models";

const reportStatusLabels: Record<ReportNoticeRow["status"], string> = {
  NOT_STARTED: "미작성", DRAFT: "작성 중", SUBMITTED: "검토 요청", CHANGES_REQUESTED: "수정 요청", REVIEWED: "검토 완료", PUBLISHED: "공개",
};

/** 공개본이 있으면 작성본 상태와 관계없이 `공개`로 보여 준다(재공개 중인 작성본 포함). */
export const reportStatusLabel = (row: ReportNoticeRow) => row.published ? "공개" : reportStatusLabels[row.status];

/** 보호자 안내 상태 문구. StatusBadge의 톤 규칙(실패·확인 필요=처리 필요, 발송 중=진행, 안내 완료=완료)과 맞춘다. */
export function noticeStatusLabel(row: ReportNoticeRow) {
  if (!row.published) return "공개 전";
  switch (row.noticeStatus) {
    case null: return "안내 전";
    case "PENDING": case "SENDING": return "발송 중";
    case "SENT": return "안내 완료";
    case "UNKNOWN": return "확인 필요";
    case "FAILED": return "발송 실패";
    case "CANCELED": return "안내 전";
  }
}

/** 반 전체 보내기에서 이 수강에 새 안내가 만들어지는지. 서버도 같은 기준(공개본 있음, 진행·접수·불명 안내 없음)으로 건너뛴다. */
export const isNoticeReady = (row: ReportNoticeRow) => row.published && !row.notified;

const batchErrors: Record<string, string> = {
  PORTAL_REPORT_RECIPIENT_NOT_FOUND: "대표 보호자 연락처가 없거나 수신을 거부했어요. 학생 정보에서 보호자 연락처와 수신 동의를 확인해 주세요.",
  PORTAL_REPORT_LINK_ISSUE_REQUIRES_ADMIN: "새 링크 발급이 필요해요. 관리자에게 새 링크 발급을 요청해 주세요.",
  PORTAL_REPORT_LINK_EXPIRY_REQUIRED: "유효한 링크가 없어요. 새 링크 만료 일시를 정해 다시 보내거나 학생별로 보내 주세요.",
  PARENT_EXPIRY_INVALID: "새 링크 만료 일시가 범위를 벗어났어요. 지금부터 180일 이내로 정해 주세요.",
  PORTAL_REPORT_LINK_URL_NOT_CONFIGURED: "보호자 포털 주소가 설정되지 않아 새 링크를 보낼 수 없어요. 시스템 담당자에게 알려 주세요.",
  PORTAL_REPORT_MESSAGE_INVALID: "안내 문구에 문자로 보낼 수 없는 글자가 있어요. 캠퍼스 설정의 리포트 안내 문구를 확인해 주세요.",
  PORTAL_REPORT_MESSAGE_TOO_LONG: "안내 문구가 너무 길어요. 캠퍼스 설정의 리포트 안내 문구를 줄여 주세요.",
  MESSAGE_REPORT_PREVIEW_NOT_ALLOWED: "학습 내용 미리보기를 연결한 템플릿이라 보내지 않았어요. 템플릿 연결을 바꾼 뒤 다시 보내 주세요.",
  PORTAL_REPORT_SEND_FAILED: "잠시 문제가 생겨 보내지 못했어요. 이 학생만 학생별 보내기로 다시 보내 주세요.",
  PORTAL_REPORT_SEND_IDEMPOTENCY_CONFLICT: "이전 요청과 설정이 달라 보내지 않았어요. 창을 닫고 다시 보내 주세요.",
};

export const batchFailureReason = (item: ReportNoticeBatchItem) =>
  (item.errorCode && batchErrors[item.errorCode]) || item.errorMessage || "보내지 못했어요. 학생별 보내기에서 다시 시도해 주세요.";

/** 반 전체 결과 한 줄의 분류. `unknown`은 도착했을 수 있으므로 실패와 따로 세고 다시 보내기를 권하지 않는다. */
export type BatchOutcomeKind = "pending" | "sent" | "failed" | "unknown" | "skipped";

/**
 * 반 전체 보내기 결과의 학생별 상태. 접수(QUEUED) 항목은 같은 키 재시도에서 이미 발송이 끝났거나 실패한
 * 기존 안내가 돌아올 수 있으므로, 결과 코드가 아니라 함께 온 linkMessage 상태를 그대로 보여 준다.
 */
export function batchItemOutcome(item: ReportNoticeBatchItem): { label: string; detail: string | null; kind: BatchOutcomeKind } {
  switch (item.result) {
    case "ALREADY_NOTIFIED": return { label: "이미 안내", detail: null, kind: "skipped" };
    case "NOT_PUBLISHED": return { label: "공개 전", detail: null, kind: "skipped" };
    case "FAILED": return { label: "발송 실패", detail: batchFailureReason(item), kind: "failed" };
    case "QUEUED": break;
  }
  switch (item.linkMessage?.status) {
    case "SENT": return { label: "안내 완료", detail: null, kind: "sent" };
    case "FAILED": return { label: "발송 실패", detail: item.linkMessage.failureReason || "보내지 못했어요. 이 학생만 학생별 보내기로 다시 보내 주세요.", kind: "failed" };
    case "CANCELED": return { label: "발송 실패", detail: item.linkMessage.failureReason || "발송이 취소됐어요. 이 학생만 학생별 보내기로 다시 보내 주세요.", kind: "failed" };
    case "UNKNOWN": return { label: "확인 필요", detail: "발송 결과를 아직 받지 못했어요. 다시 보내지 말고 목록에서 안내 상태를 확인해 주세요.", kind: "unknown" };
    default: return { label: "발송 중", detail: null, kind: "pending" };
  }
}
