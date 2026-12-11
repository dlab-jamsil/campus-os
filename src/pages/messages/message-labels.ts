import type { MessageTemplateProviderStatus, MessageChannelPolicy } from "../../entities/messages/message-models";
export const providerStatusLabels: Record<MessageTemplateProviderStatus, string> = { UNLINKED: "초안", PENDING: "심사 중", APPROVED: "승인됨", REJECTED: "반려됨", SUSPENDED: "사용 중지", UNKNOWN: "확인 필요" };
export const policyLabels: Record<MessageChannelPolicy, string> = { ALIMTALK_FIRST: "알림톡 우선", ALIMTALK_ONLY: "알림톡만", SMS_ONLY: "문자만" };
export const policyDescriptions: Record<MessageChannelPolicy, string> = { ALIMTALK_FIRST: "알림톡이 확정 실패하면 문자로 대신 보냅니다.", ALIMTALK_ONLY: "문자로 대신 보내지 않습니다.", SMS_ONLY: "SMS 또는 긴 문자(LMS)로 보냅니다." };
export const deliveryLabels = { PENDING: "대기", SENDING: "접수 중", SENT: "접수됨", FAILED: "실패", UNKNOWN: "확인 필요" } as const;
