import type { MessageCampaignStatus, MessageTargetType, MessageTemplateProviderStatus, MessageChannelPolicy, MessageDeliveryStatus, MessageTemplateChannelValue } from "../../entities/messages/message-models";
export const providerStatusLabels: Record<MessageTemplateProviderStatus, string> = { UNLINKED: "초안", PENDING: "심사 중", APPROVED: "승인됨", REJECTED: "반려됨", SUSPENDED: "사용 중지", UNKNOWN: "확인 필요" };
export const policyLabels: Record<MessageChannelPolicy, string> = { ALIMTALK_FIRST: "알림톡 우선", ALIMTALK_ONLY: "알림톡만", SMS_ONLY: "문자만" };
export const policyDescriptions: Record<MessageChannelPolicy, string> = { ALIMTALK_FIRST: "알림톡이 확정 실패하면 문자로 대신 보냅니다.", ALIMTALK_ONLY: "문자로 대신 보내지 않습니다.", SMS_ONLY: "SMS 또는 긴 문자(LMS)로 보냅니다." };
export const UNKNOWN_VALUE_LABEL = "알 수 없음";
export const deliveryLabels: Record<MessageDeliveryStatus, string> = { PENDING: "대기", SENDING: "접수 중", SENT: "접수됨", FAILED: "실패", UNKNOWN: "확인 필요", CANCELED: "취소됨", UNRECOGNIZED: UNKNOWN_VALUE_LABEL };
export const campaignStatusLabels: Record<MessageCampaignStatus, string> = { DRAFT: "작성 중", SCHEDULED: "예약", SENDING: "발송 중", COMPLETED: "발송 완료", PARTIALLY_FAILED: "일부 실패", FAILED: "발송 실패", CANCELED: "취소됨", UNRECOGNIZED: UNKNOWN_VALUE_LABEL };
export const channelLabels: Record<MessageTemplateChannelValue, string> = { TEXT: "문자", ALIMTALK: "알림톡", FRIENDTALK: "친구톡", RCS_TEMPLATE: "RCS", UNRECOGNIZED: UNKNOWN_VALUE_LABEL };
// Records cover today's union; the fallback keeps an unexpected runtime value from crashing the render.
export const labelOf = <K extends string>(labels: Record<K, string>, value: K | null | undefined) => (value ? labels[value] : undefined) ?? UNKNOWN_VALUE_LABEL;

/** Target names shown in confirmation and history. CUSTOM (older campaigns) is the same student selection. */
export const targetTypeLabels: Record<MessageTargetType, string> = { STUDENT: "학생 선택", CUSTOM: "학생 선택", CLASS: "수업 전체", ABSENT_STUDENTS: "결석 학생", ALL: "전체 원생" };

/** History line for a campaign: CLASS·ABSENT_STUDENTS·ALL reach only the primary guardian, a student selection may reach every guardian. */
export function targetSummary(value: MessageTargetType | "UNRECOGNIZED") {
  if (value === "UNRECOGNIZED") return UNKNOWN_VALUE_LABEL;
  return `${targetTypeLabels[value]} · ${value === "STUDENT" || value === "CUSTOM" ? "보호자에게 발송" : "대표 보호자에게 발송"}`;
}
