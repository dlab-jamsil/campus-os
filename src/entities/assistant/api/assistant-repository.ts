import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { isApiError } from "../../../shared/api/api-error";
import { asArray, asBoolean, asEnumOr, asId, asNonNegativeInteger, asRecord, asString, WireContractError } from "../../../shared/api/wire-contract";
import {
  assistantActionStatuses, assistantNotices, assistantTurnErrors,
  type AssistantActionCard, type AssistantActionOutcome, type AssistantChoices, type AssistantConversation, type AssistantFailure,
  type AssistantMessageInput, type AssistantStatus, type AssistantTurn,
} from "../models";

export type AssistantRequester = { request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> };

/** 서버의 한 턴은 최대 20초다. 공통 기본값(10초)보다 넉넉히 기다린다. */
const TURN_TIMEOUT_MS = 30_000;

export const newClientId = () => typeof globalThis.crypto?.randomUUID === "function"
  ? globalThis.crypto.randomUUID()
  : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, char => {
    const random = Math.floor(Math.random() * 16);
    return (char === "x" ? random : (random & 0x3) | 0x8).toString(16);
  });

const optionalString = (value: unknown, path: string) => value === undefined || value === null ? null : asString(value, path);
const optionalTime = (value: unknown, path: string) => value === undefined || value === null ? null : asString(value, path).slice(0, 5);

/** 앱 안의 경로만 링크로 쓴다. 외부 주소·스킴은 버린다. */
export const safeAppLink = (value: unknown): string | null =>
  typeof value === "string" && /^\/(?!\/)[\w\-/?=&.%]*$/.test(value) ? value : null;

export function parseActionCard(value: unknown, path = "action"): AssistantActionCard {
  const data = asRecord(value, path);
  return {
    id: String(asId(data.id, `${path}.id`)),
    tool: asString(data.tool, `${path}.tool`),
    status: asEnumOr(data.status, assistantActionStatuses, "UNKNOWN" as const),
    title: optionalString(data.title, `${path}.title`),
    description: optionalString(data.description, `${path}.description`),
    confirmLabel: optionalString(data.confirmLabel, `${path}.confirmLabel`),
    studentLabel: optionalString(data.studentLabel, `${path}.studentLabel`),
    date: optionalString(data.date, `${path}.date`),
    startsAt: optionalTime(data.startsAt, `${path}.startsAt`),
    className: optionalString(data.className, `${path}.className`),
    courseName: optionalString(data.courseName, `${path}.courseName`),
    reason: optionalString(data.reason, `${path}.reason`),
    expiresAt: asString(data.expiresAt, `${path}.expiresAt`),
  };
}

function parseChoices(value: unknown, path: string): AssistantChoices | null {
  if (value === undefined || value === null) return null;
  const data = asRecord(value, path);
  const options = asArray(data.options, `${path}.options`).map((item, index) => {
    const option = asRecord(item, `${path}.options[${index}]`);
    return { optionKey: asString(option.optionKey, `${path}.options[${index}].optionKey`), label: asString(option.label, `${path}.options[${index}].label`) };
  });
  return options.length ? { choiceSetId: asString(data.choiceSetId, `${path}.choiceSetId`), options } : null;
}

export function parseTurn(value: unknown, path = "turn"): AssistantTurn {
  const data = asRecord(value, path);
  const role = asEnumOr(data.role, ["USER", "ASSISTANT"] as const, null);
  if (!role) throw new WireContractError(`${path}.role`, "USER | ASSISTANT");
  return {
    id: data.id === undefined || data.id === null ? null : String(asId(data.id, `${path}.id`)),
    role,
    clientMessageId: optionalString(data.clientMessageId, `${path}.clientMessageId`),
    text: asString(data.text ?? "", `${path}.text`),
    choices: parseChoices(data.choices, `${path}.choices`),
    action: data.action === undefined || data.action === null ? null : parseActionCard(data.action, `${path}.action`),
    notices: asArray(data.notices ?? [], `${path}.notices`).flatMap(item => {
      const notice = asEnumOr(item, assistantNotices, null);
      return notice ? [notice] : [];
    }),
    errorCode: data.errorCode === undefined || data.errorCode === null ? null : asEnumOr(data.errorCode, assistantTurnErrors, "OTHER" as const),
    fallbackLink: safeAppLink(data.fallbackLink),
    createdAt: asString(data.createdAt, `${path}.createdAt`),
  };
}

export function parseConversation(value: unknown): AssistantConversation {
  const data = asRecord(value);
  return {
    id: String(asId(data.id, "id")),
    expiresAt: asString(data.expiresAt, "expiresAt"),
    turns: asArray(data.turns ?? [], "turns").map((turn, index) => parseTurn(turn, `turns[${index}]`)),
  };
}

export function parseActionOutcome(value: unknown): AssistantActionOutcome {
  const data = asRecord(value);
  const result = data.result === undefined || data.result === null ? null : asRecord(data.result, "result");
  return {
    status: asEnumOr(data.status, assistantActionStatuses, "UNKNOWN" as const),
    action: data.action === undefined || data.action === null ? null : parseActionCard(data.action),
    errorCode: optionalString(data.errorCode, "errorCode"),
    newAction: data.newAction === undefined || data.newAction === null ? null : parseActionCard(data.newAction, "newAction"),
    result: result && {
      plannedAbsenceId: result.plannedAbsenceId === undefined || result.plannedAbsenceId === null ? null : String(asNonNegativeInteger(result.plannedAbsenceId, "result.plannedAbsenceId")),
      created: typeof result.created === "boolean" ? result.created : null,
      link: safeAppLink(result.link),
    },
  };
}

export function parseAssistantStatus(value: unknown): AssistantStatus {
  const data = asRecord(value);
  return { enabled: asBoolean(data.enabled, "enabled"), noticeAcknowledged: asBoolean(data.noticeAcknowledged, "noticeAcknowledged") };
}

const errorBody = (cause: unknown) => isApiError(cause) && cause.details && typeof cause.details === "object" ? cause.details as Record<string, unknown> : null;
const errorCode = (cause: unknown) => {
  const code = errorBody(cause)?.code;
  return typeof code === "string" ? code : null;
};

/** 서버 오류를 화면 안내 종류로만 바꾼다. 응답 메시지와 입력 원문은 버린다. */
export function assistantFailure(cause: unknown): AssistantFailure {
  if (!isApiError(cause)) return { kind: "unknown" };
  if (cause.kind === "network") return { kind: "network" };
  if (cause.kind === "timeout") return { kind: "timeout" };
  switch (errorCode(cause)) {
    case "ASSISTANT_DISABLED": return { kind: "disabled" };
    case "ASSISTANT_FORBIDDEN": return { kind: "forbidden" };
    case "AI_ASSIST_NOTICE_REQUIRED": return { kind: "notice-required" };
    case "ASSISTANT_CONVERSATION_NOT_FOUND": case "ASSISTANT_CONVERSATION_EXPIRED": return { kind: "conversation-gone" };
    case "ASSISTANT_TURN_IN_PROGRESS": return { kind: "turn-in-progress" };
    case "ASSISTANT_CHOICE_STALE": case "ASSISTANT_CHOICE_OPTION_INVALID": return { kind: "choice-stale" };
    case "ASSISTANT_MESSAGE_INVALID": return { kind: "invalid-message" };
    case "ASSISTANT_ACTION_EXPIRED": return { kind: "action-expired" };
    case "ASSISTANT_ACTION_ALREADY_RESOLVED": case "ASSISTANT_CONFIRM_REQUEST_REUSED": return { kind: "action-resolved" };
    case "ASSISTANT_ACTION_FORBIDDEN": return { kind: "action-forbidden" };
    case "ASSISTANT_ACTION_NOT_FOUND": return { kind: "action-not-found" };
    case "ASSISTANT_CONFIRM_RETRY": return { kind: "confirm-retry" };
  }
  if (cause.status === 403) return { kind: "forbidden" };
  if (cause.status === 410) return { kind: "action-expired" };
  return { kind: "unknown" };
}

/** 확인 409 중 대상이 바뀐 경우(STALE)는 오류가 아니라 새 미리보기를 담은 결과다. */
const staleOutcome = (cause: unknown): AssistantActionOutcome | null => {
  if (!isApiError(cause) || cause.status !== 409) return null;
  const body = errorBody(cause);
  if (!body || body.status !== "STALE") return null;
  try { return parseActionOutcome(body); } catch { return null; }
};

const numericId = (value: string) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("도우미 식별자가 올바르지 않습니다.");
  return id;
};

export function createAssistantRepository(requester: AssistantRequester) {
  return {
    async status(signal?: AbortSignal) {
      return parseAssistantStatus((await requester.request("/v1/assistant/status", { signal })).data);
    },
    /** 첫 사용 안내 확인은 작성 도우미와 같은 계정 기록을 쓴다. 안내 판(version)은 작성 도우미 상태에서 읽는다. */
    async acknowledgeNotice() {
      const status = asRecord((await requester.request("/v1/ai-assist/status")).data);
      const noticeVersion = asNonNegativeInteger(status.noticeVersion, "noticeVersion");
      await requester.request("/v1/ai-assist/acknowledgement", { method: "PUT", body: { noticeVersion } });
    },
    async createConversation() {
      return parseConversation((await requester.request("/v1/assistant/conversations", { method: "POST" })).data);
    },
    async getConversation(conversationId: string, signal?: AbortSignal) {
      return parseConversation((await requester.request(`/v1/assistant/conversations/${numericId(conversationId)}`, { signal })).data);
    },
    async deleteConversation(conversationId: string) {
      await requester.request(`/v1/assistant/conversations/${numericId(conversationId)}`, { method: "DELETE" });
    },
    async sendMessage(conversationId: string, clientMessageId: string, input: AssistantMessageInput) {
      const body = "text" in input ? { clientMessageId, text: input.text } : { clientMessageId, selection: input.selection };
      return parseTurn((await requester.request(`/v1/assistant/conversations/${numericId(conversationId)}/messages`, { method: "POST", body, timeoutMs: TURN_TIMEOUT_MS })).data);
    },
    async confirmAction(actionId: string, clientRequestId: string): Promise<AssistantActionOutcome> {
      try {
        return parseActionOutcome((await requester.request(`/v1/assistant/actions/${numericId(actionId)}/confirm`, { method: "POST", body: { clientRequestId } })).data);
      } catch (cause) {
        const stale = staleOutcome(cause);
        if (stale) return stale;
        throw cause;
      }
    },
    async cancelAction(actionId: string) {
      return parseActionOutcome((await requester.request(`/v1/assistant/actions/${numericId(actionId)}/cancel`, { method: "POST" })).data);
    },
  };
}

export type AssistantRepository = ReturnType<typeof createAssistantRepository>;
