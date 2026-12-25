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

/** 리포트 초안에 모을 서버 자료(`POST /v1/ai-assist/report-drafts`의 `sources`). */
export const reportDraftSources = ["CLASS_LOG", "STUDENT_NOTE", "ATTENDANCE", "ASSESSMENT", "GOAL_PROGRESS"] as const;
export type ReportDraftSource = typeof reportDraftSources[number];
export const reportDraftKinds = ["TEXT", "STRENGTH", "IMPROVEMENT"] as const;
/** TEXT: 블록 본문, STRENGTH: 잘한 점 항목 하나, IMPROVEMENT: 보완할 점 항목의 지도 방법(remedy). */
export type ReportDraftKind = typeof reportDraftKinds[number];
export const reportDraftWarnings = ["MASK_TOKEN_REMAINING", "NUMBER_NOT_IN_SOURCE"] as const;
export type ReportDraftWarning = typeof reportDraftWarnings[number];
export const reportDraftViolations = ["EMPTY", "TOO_LONG", "PERSONAL_DATA", "URL_NOT_IN_SOURCE", "ADVERTISING", "BANNED_TERM"] as const;
export type ReportDraftViolation = typeof reportDraftViolations[number] | "OTHER";

export type ReportDraftInput = {
  enrollmentId: string;
  semesterId: string;
  phase: "BEGINNING" | "MIDDLE" | "ENDING";
  sources: ReportDraftSource[];
  teacherNote: string;
  /** 초안을 받을 블록 key. 블록마다 따로 요청한다. */
  blockKeys: string[];
};

export type ReportDraftBlock = { key: string; kind: ReportDraftKind; text: string; warnings: ReportDraftWarning[] };

export type ReportDraftResult = {
  requestId: number;
  blocks: ReportDraftBlock[];
  omitted: { key: string; violations: ReportDraftViolation[] }[];
  /** 실제로 보낸 자료 종류(`TEACHER_NOTE` 포함). 모르는 값은 버린다. */
  sourcesUsed: Array<ReportDraftSource | "TEACHER_NOTE">;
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
  | { kind: "report-not-found" }
  | { kind: "block-not-draftable" }
  | { kind: "source-empty" }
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
  draftReport: (input: ReportDraftInput, signal?: AbortSignal) => Promise<ReportDraftResult>;
  /** 사용 결과는 사용량 지표(삽입률)용이다. 실패해도 작성 흐름을 막지 않는다. */
  recordOutcome: (requestId: number, outcome: AiAssistOutcome) => Promise<void>;
  setRemainingToday: (remaining: number) => void;
  /**
   * 생성 응답이 기능 꺼짐(503 `AI_ASSIST_DISABLED`)이나 권한 없음(403)이면 같은 화면의 모든 도우미를 막는다.
   * 상태를 다시 읽으면(`status.retry`) 풀린다.
   */
  suspended: "disabled" | "forbidden" | null;
  suspend: (reason: "disabled" | "forbidden") => void;
};
