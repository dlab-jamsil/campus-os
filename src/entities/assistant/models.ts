/**
 * 운영 도우미(서버 `/v1/assistant/*`) 도메인 타입.
 * 카드 문구·학생 표시 이름은 서버 템플릿이 만든 값이며 화면은 그대로 보여 주기만 한다.
 */

export type AssistantStatus = { enabled: boolean; noticeAcknowledged: boolean };

/** 서버 행동 상태. 이 화면이 모르는 새 상태는 `UNKNOWN`으로 받아 버튼 없이 보여 준다. */
export const assistantActionStatuses = ["PROPOSED", "EXECUTED", "FAILED", "CANCELLED", "EXPIRED", "STALE"] as const;
export type AssistantActionStatus = typeof assistantActionStatuses[number] | "UNKNOWN";

export type AssistantActionCard = {
  id: string;
  tool: string;
  status: AssistantActionStatus;
  title: string | null;
  description: string | null;
  confirmLabel: string | null;
  studentLabel: string | null;
  date: string | null;
  startsAt: string | null;
  className: string | null;
  courseName: string | null;
  reason: string | null;
  expiresAt: string;
};

export type AssistantChoiceOption = { optionKey: string; label: string };
export type AssistantChoices = { choiceSetId: string; options: AssistantChoiceOption[] };

/** 입력 가림 안내. 모르는 값은 버린다. */
export const assistantNotices = ["NUMERIC_ID_MASKED", "CONTACT_REDACTED"] as const;
export type AssistantNotice = typeof assistantNotices[number];

/** 공급자 답 대신 보낸 안내 종류. 모르는 코드는 `OTHER`로 받아 서버 문장과 출결 화면 링크만 보여 준다. */
export const assistantTurnErrors = ["ASSISTANT_LIMIT_EXCEEDED", "ASSISTANT_UNAVAILABLE", "ASSISTANT_TIMEOUT", "ASSISTANT_TURN_LIMIT"] as const;
export type AssistantTurnError = typeof assistantTurnErrors[number] | "OTHER";

export type AssistantTurn = {
  /** 서버 메시지 ID. 답을 저장하지 못한 이전 메시지의 안내면 null이다. */
  id: string | null;
  role: "USER" | "ASSISTANT";
  clientMessageId: string | null;
  text: string;
  choices: AssistantChoices | null;
  action: AssistantActionCard | null;
  notices: AssistantNotice[];
  errorCode: AssistantTurnError | null;
  /** 앱 안 경로(`/attendance…`)만 남긴다. */
  fallbackLink: string | null;
  createdAt: string;
};

export type AssistantConversation = { id: string; expiresAt: string; turns: AssistantTurn[] };

export type AssistantActionResult = { plannedAbsenceId: string | null; created: boolean | null; link: string | null };

export type AssistantActionOutcome = {
  status: AssistantActionStatus;
  action: AssistantActionCard | null;
  /** FAILED·STALE의 서버 오류 코드. 화면 문구는 코드로 고른다. */
  errorCode: string | null;
  /** STALE이면 같은 대화에 새로 만든 미리보기. 더 제안할 수 없으면 null. */
  newAction: AssistantActionCard | null;
  result: AssistantActionResult | null;
};

export type AssistantMessageInput = { text: string } | { selection: { choiceSetId: string; optionKey: string } };

/** 화면 안내를 고르는 정규화된 실패. 서버 메시지·입력 원문은 담지 않는다. */
export type AssistantFailure =
  | { kind: "disabled" }
  | { kind: "forbidden" }
  | { kind: "notice-required" }
  | { kind: "conversation-gone" }
  | { kind: "turn-in-progress" }
  | { kind: "choice-stale" }
  | { kind: "invalid-message" }
  | { kind: "action-expired" }
  | { kind: "action-resolved" }
  | { kind: "action-forbidden" }
  | { kind: "action-not-found" }
  | { kind: "confirm-retry" }
  | { kind: "network" }
  | { kind: "timeout" }
  | { kind: "unknown" };

/** 화면에 쌓는 한 줄. 서버 턴이거나, 아직 답을 받지 못한 직원 메시지다. */
export type AssistantEntry =
  | { kind: "turn"; key: string; turn: AssistantTurn }
  | { kind: "outgoing"; key: string; clientMessageId: string; text: string; input: AssistantMessageInput; state: "sending" | "failed"; failure: AssistantFailure | null };

/** 카드의 최신 상태. 확인·취소 응답과 409 재확인 결과를 담는다. */
export type AssistantActionState = {
  card: AssistantActionCard;
  pending: "confirm" | "cancel" | null;
  failure: AssistantFailure | null;
  outcome: AssistantActionOutcome | null;
  /** 대상이 바뀌어 새로 만든 미리보기 ID. */
  nextActionId: string | null;
};

/** 화면에 내려 주는 운영 도우미 경계. app/state가 만들고 page·feature는 이 계약만 쓴다. */
export type OpsAssistantAccess = {
  status: { data: AssistantStatus | null; isLoading: boolean; error: Error | null; retry: () => void };
  /** 대화 중 서버가 꺼짐·권한 없음으로 거절했다. 상태를 다시 읽으면 풀린다. */
  blocked: "disabled" | "forbidden" | null;
  entries: AssistantEntry[];
  actions: Record<string, AssistantActionState>;
  /** 이미 고른 후보 선택 세트와 고른 라벨. */
  selections: Record<string, string>;
  isSending: boolean;
  acknowledge: () => Promise<void>;
  send: (text: string) => void;
  choose: (choiceSetId: string, optionKey: string, label: string) => void;
  retry: (clientMessageId: string) => void;
  confirm: (actionId: string) => void;
  cancel: (actionId: string) => void;
  clear: () => Promise<void>;
};
