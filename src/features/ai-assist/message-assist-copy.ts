import type { AiAssistFailure, AiAssistPurpose, AiAssistStatus, MessageDraftMode, MessageDraftWarning, MessagePurposeHint } from "../../entities/ai-assist/models";

export const modeLabels: Record<Exclude<MessageDraftMode, "ALIMTALK_FALLBACK">, string> = {
  DRAFT: "새로 쓰기",
  REWRITE: "다듬기",
  SHORTEN: "줄이기",
};
export const modePurpose: Record<MessageDraftMode, AiAssistPurpose> = {
  DRAFT: "MESSAGE_DRAFT",
  REWRITE: "MESSAGE_REWRITE",
  SHORTEN: "MESSAGE_REWRITE",
  ALIMTALK_FALLBACK: "ALIMTALK_FALLBACK",
};
export const purposeHintLabels: Record<MessagePurposeHint, string> = {
  GENERAL: "일반 안내",
  SCHEDULE_CHANGE: "일정 변경",
  CLASS_CANCELLATION: "휴강",
  MAKEUP_CLASS: "보강",
  EVENT: "행사",
};
export const warningLabels: Record<MessageDraftWarning, string> = {
  SMS_LENGTH_EXCEEDED: "단문 길이(90byte)를 넘어 장문으로 보내요.",
  MASK_TOKEN_REMAINING: "[다른 학생]·[연락처] 같은 가림 표시가 남아 있어요. 넣은 뒤 고쳐 주세요.",
  NUMBER_NOT_IN_SOURCE: "입력에 없던 숫자가 있어요. 날짜·시간을 확인해 주세요.",
};

const kept = "작성한 내용은 그대로 있어요.";
const minutes = (seconds: number) => Math.max(1, Math.ceil(seconds / 60));

/** 실패 안내. 개발 용어·서버 메시지는 쓰지 않고 다음 행동을 적는다. */
export function failureMessage(failure: AiAssistFailure) {
  switch (failure.kind) {
    case "disabled": return `지금은 작성 도우미를 사용할 수 없어요. 직접 작성해 주세요. ${kept}`;
    case "invalid-budget": return `작성 도우미 운영 설정을 확인해야 해요. 관리자에게 알려 주세요. ${kept}`;
    case "unavailable": return `작성 도우미가 응답하지 않아요. 잠시 후 다시 시도하거나 직접 작성해 주세요. ${kept}`;
    case "timeout": return `초안을 만드는 시간이 너무 오래 걸렸어요. 다시 시도하거나 직접 작성해 주세요. ${kept}`;
    case "output-rejected": return `초안을 만들지 못했어요. 내용을 조금 바꿔 다시 시도하거나 직접 작성해 주세요. ${kept}`;
    case "template-variable-rejected": return "템플릿 변수 이름에 이름이나 연락처처럼 보이는 값이 있어 대체 문자를 만들 수 없어요. 템플릿에서 변수 이름을 바꿔 주세요.";
    case "template-not-found": return "선택한 알림톡 템플릿을 찾을 수 없어요. 템플릿을 다시 골라 주세요.";
    case "rate-limited": return failure.retryAfterSeconds
      ? `요청이 많아요. ${failure.retryAfterSeconds < 60 ? `${failure.retryAfterSeconds}초` : `${minutes(failure.retryAfterSeconds)}분`} 뒤에 다시 시도해 주세요. ${kept}`
      : `요청이 많아요. 잠시 후 다시 시도해 주세요. ${kept}`;
    case "daily-limit": return `오늘 쓸 수 있는 횟수를 모두 썼어요.${failure.retryAfterSeconds ? ` 약 ${Math.max(1, Math.ceil(failure.retryAfterSeconds / 3600))}시간 뒤에 다시 쓸 수 있어요.` : ""} 직접 작성해 주세요.`;
    case "budget-exhausted": return "이번 달 캠퍼스 사용 한도를 모두 썼어요. 직접 작성해 주세요.";
    case "request-key-reused": return `같은 요청이 이미 처리됐어요. 다시 시도하면 새 요청으로 보내요. ${kept}`;
    case "invalid-request": return "입력한 내용을 확인해 주세요. 꼭 들어갈 내용은 500자, 본문은 2,000자까지 보낼 수 있어요.";
    case "network": return `연결하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요. ${kept}`;
    case "forbidden": return "작성 도우미를 쓸 수 있는 권한이 없어요.";
    case "notice-required": return "작성 도우미를 쓰기 전에 안내를 확인해 주세요.";
    default: return `초안을 만들지 못했어요. 잠시 후 다시 시도해 주세요. ${kept}`;
  }
}

/** 실패 후 `초안 만들기`를 다시 누를 수 있는지. 꺼짐·한도처럼 다시 눌러도 같은 결과인 경우는 막는다. */
export const blocksRetry = (failure: AiAssistFailure) =>
  ["disabled", "invalid-budget", "daily-limit", "budget-exhausted", "forbidden"].includes(failure.kind);

export type AssistAvailability = { state: "hidden" } | { state: "ready" } | { state: "blocked"; reason: string };

/**
 * 상태 조회만으로 도우미를 보여 줄지 정한다. 캠퍼스에서 해당 용도를 허용하지 않았으면 숨기고, 허용했지만 공급자 준비·한도·예산
 * 때문에 못 쓰면 이유를 보여 준다. 상태 응답에는 캠퍼스 스위치가 따로 없어, 나머지 조건이 모두 맞는데 쓸 수 없으면 꺼진 것으로 보고 숨긴다.
 */
export function assistAvailability(status: AiAssistStatus | null, purposes: AiAssistPurpose[]): AssistAvailability {
  if (!status || !purposes.some(purpose => status.purposes.includes(purpose))) return { state: "hidden" };
  // 마지막 성공 직후에는 상태가 아직 enabled여도 남은 횟수가 0이면 새로 만들 수 없다.
  if (status.enabled && status.remainingToday > 0) return { state: "ready" };
  if (!status.providerReady) return { state: "blocked", reason: "작성 도우미가 아직 준비되지 않았어요. 직접 작성해 주세요." };
  if (status.remainingToday === 0) return { state: "blocked", reason: "오늘 쓸 수 있는 횟수를 모두 썼어요. 직접 작성해 주세요." };
  if (status.budget === "EXHAUSTED") return { state: "blocked", reason: "이번 달 캠퍼스 사용 한도를 모두 썼어요. 직접 작성해 주세요." };
  return { state: "hidden" };
}
