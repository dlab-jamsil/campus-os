/** 작성 도우미(서버 `/v1/ai-assist/*`) 도메인 타입. 결과는 편집기에 넣는 초안일 뿐 저장·발송하지 않는다. */
export const aiAssistPurposes = ["MESSAGE_DRAFT", "MESSAGE_REWRITE", "ALIMTALK_FALLBACK", "TEMPLATE_DRAFT", "FEEDBACK_DRAFT", "REPORT_DRAFT"] as const;
export type AiAssistPurpose = typeof aiAssistPurposes[number];
export const budgetStates = ["OK", "NEAR_LIMIT", "EXHAUSTED"] as const;
export type AiAssistBudgetState = typeof budgetStates[number];

export type AiAssistStatus = {
  enabled: boolean;
  providerReady: boolean;
  purposes: AiAssistPurpose[];
  remainingToday: number;
  budget: AiAssistBudgetState;
  noticeVersion: number;
  noticeAcknowledged: boolean;
};

export const messageDraftModes = ["DRAFT", "REWRITE", "SHORTEN", "ALIMTALK_FALLBACK"] as const;
export type MessageDraftMode = typeof messageDraftModes[number];
export const messagePurposeHints = ["GENERAL", "SCHEDULE_CHANGE", "CLASS_CANCELLATION", "MAKEUP_CLASS", "EVENT"] as const;
export type MessagePurposeHint = typeof messagePurposeHints[number];
export type MessageDraftLength = "LMS" | "SMS";
export type MessageDraftTone = "POLITE" | "FRIENDLY";
/** 자유 문자에서 수신자별로 서버가 바꿔 넣는 변수. 실제 이름은 프롬프트에 보내지 않는다. */
export const messageDraftVariables = ["student", "guardian"] as const;

export type MessageDraftInput = {
  mode: MessageDraftMode;
  purposeHint: MessagePurposeHint;
  keyPoints: string;
  existingText: string;
  length: MessageDraftLength;
  tone: MessageDraftTone;
  templateId: string | null;
};

export const draftWarnings = ["SMS_LENGTH_EXCEEDED", "MASK_TOKEN_REMAINING", "NUMBER_NOT_IN_SOURCE"] as const;
export type MessageDraftWarning = typeof draftWarnings[number];

export type MessageDraft = {
  content: string;
  bytes: number;
  messageType: "SMS" | "LMS";
  variables: string[];
  warnings: MessageDraftWarning[];
};

export type MessageDraftResult = {
  requestId: number;
  drafts: MessageDraft[];
  inputRedacted: boolean;
  remainingToday: number;
};

export type AiAssistOutcome = "INSERTED" | "DISCARDED";

/** 사용자 안내를 고르는 정규화된 실패 종류. 서버 메시지·입력 원문은 담지 않는다. */
export type AiAssistFailure =
  | { kind: "forbidden" }
  | { kind: "notice-required" }
  | { kind: "request-key-reused" }
  | { kind: "disabled" }
  | { kind: "unavailable" }
  | { kind: "timeout" }
  | { kind: "output-rejected" }
  | { kind: "template-variable-rejected" }
  | { kind: "template-not-found" }
  | { kind: "invalid-budget" }
  | { kind: "rate-limited"; retryAfterSeconds: number | null }
  | { kind: "daily-limit"; retryAfterSeconds: number | null }
  | { kind: "budget-exhausted" }
  | { kind: "invalid-request" }
  | { kind: "network" }
  | { kind: "unknown" };

/** 화면에 내려 주는 작성 도우미 경계. app/state가 만들고 page·feature는 이 계약만 쓴다. */
export type AiAssistAccess = {
  status: { data: AiAssistStatus | null; isLoading: boolean; error: Error | null; retry: () => void };
  acknowledge: () => Promise<void>;
  draftMessage: (input: MessageDraftInput, signal?: AbortSignal) => Promise<MessageDraftResult>;
  /** 사용 결과는 사용량 지표(삽입률)용이다. 실패해도 작성 흐름을 막지 않는다. */
  recordOutcome: (requestId: number, outcome: AiAssistOutcome) => Promise<void>;
  setRemainingToday: (remaining: number) => void;
};
