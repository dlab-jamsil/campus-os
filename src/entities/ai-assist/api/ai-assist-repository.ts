import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { isApiError } from "../../../shared/api/api-error";
import { asArray, asBoolean, asEnum, asEnumOr, asId, asNonNegativeInteger, asRecord, asString } from "../../../shared/api/wire-contract";
import {
  aiAssistPurposes, budgetStates, draftWarnings, messageDraftVariables, reportDraftKinds, reportDraftSources, reportDraftViolations, reportDraftWarnings,
  type AiAssistFailure, type AiAssistOutcome, type AiAssistStatus, type MessageDraftInput, type MessageDraftResult, type MessageDraftWarning,
  type ReportDraftInput, type ReportDraftResult,
} from "../models";

export type AiAssistRequester = { request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> };

// 시도마다 새 키를 쓴다(같은 키는 이전 기록을 돌려줘 초안을 다시 받을 수 없다). 키에는 본문·개인 정보를 넣지 않는다.
const randomPart = () => typeof globalThis.crypto?.randomUUID === "function"
  ? globalThis.crypto.randomUUID()
  : `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
export const newRequestKey = () => `assist-${Date.now()}-${randomPart()}`.slice(0, 100);

export function parseAiAssistStatus(value: unknown): AiAssistStatus {
  const data = asRecord(value);
  return {
    enabled: asBoolean(data.enabled, "enabled"),
    providerReady: asBoolean(data.providerReady, "providerReady"),
    // 새 목적이 추가돼도 상태 조회 전체를 버리지 않는다.
    purposes: asArray(data.purposes, "purposes").flatMap(item => {
      const purpose = asEnumOr(item, aiAssistPurposes, null);
      return purpose ? [purpose] : [];
    }),
    remainingToday: asNonNegativeInteger(data.remainingToday, "remainingToday"),
    budget: asEnumOr(data.campusBudgetState, budgetStates, "EXHAUSTED"),
    noticeVersion: asNonNegativeInteger(data.noticeVersion, "noticeVersion"),
    noticeAcknowledged: asBoolean(data.noticeAcknowledged, "noticeAcknowledged"),
  };
}

export function parseMessageDraftResult(value: unknown): MessageDraftResult {
  const data = asRecord(value);
  return {
    requestId: asId(data.requestId, "requestId"),
    drafts: asArray(data.drafts, "drafts").map((item, index) => {
      const draft = asRecord(item, `drafts[${index}]`);
      return {
        content: asString(draft.content, `drafts[${index}].content`),
        bytes: asNonNegativeInteger(draft.bytes, `drafts[${index}].bytes`),
        messageType: asEnum(draft.messageType, ["SMS", "LMS"] as const, `drafts[${index}].messageType`),
        variables: asArray(draft.variables ?? [], `drafts[${index}].variables`).map(name => asString(name, `drafts[${index}].variables`)),
        warnings: asArray(draft.warnings ?? [], `drafts[${index}].warnings`).flatMap(warning => {
          const known = asEnumOr(warning, draftWarnings, null);
          return known ? [known as MessageDraftWarning] : [];
        }),
      };
    }),
    inputRedacted: asArray(data.warnings ?? [], "warnings").includes("INPUT_REDACTED"),
    remainingToday: asNonNegativeInteger(data.remainingToday, "remainingToday"),
  };
}

export function parseReportDraftResult(value: unknown): ReportDraftResult {
  const data = asRecord(value);
  return {
    requestId: asId(data.requestId, "requestId"),
    blocks: asArray(data.blocks, "blocks").map((item, index) => {
      const block = asRecord(item, `blocks[${index}]`);
      return {
        key: asString(block.key, `blocks[${index}].key`),
        kind: asEnum(block.kind, reportDraftKinds, `blocks[${index}].kind`),
        text: asString(block.text, `blocks[${index}].text`),
        warnings: asArray(block.warnings ?? [], `blocks[${index}].warnings`).flatMap(warning => {
          const known = asEnumOr(warning, reportDraftWarnings, null);
          return known ? [known] : [];
        }),
      };
    }),
    omitted: asArray(data.omitted ?? [], "omitted").map((item, index) => {
      const omitted = asRecord(item, `omitted[${index}]`);
      return {
        key: asString(omitted.key, `omitted[${index}].key`),
        violations: asArray(omitted.violations ?? [], `omitted[${index}].violations`).map(violation => asEnumOr(violation, reportDraftViolations, "OTHER" as const)),
      };
    }),
    sourcesUsed: asArray(data.sourcesUsed ?? [], "sourcesUsed").flatMap(item => {
      const known = asEnumOr(item, [...reportDraftSources, "TEACHER_NOTE"] as const, null);
      return known ? [known] : [];
    }),
    inputRedacted: asArray(data.warnings ?? [], "warnings").includes("INPUT_REDACTED"),
    remainingToday: asNonNegativeInteger(data.remainingToday, "remainingToday"),
  };
}

const errorCode = (cause: unknown) => isApiError(cause) && cause.details && typeof cause.details === "object"
  && typeof (cause.details as { code?: unknown }).code === "string" ? (cause.details as { code: string }).code : null;

/** 서버 오류를 화면 안내 종류로만 바꾼다. 응답 메시지와 입력 원문은 버린다. */
export function aiAssistFailure(cause: unknown): AiAssistFailure {
  if (!isApiError(cause)) return { kind: "unknown" };
  if (cause.kind === "network" || cause.kind === "timeout") return { kind: "network" };
  const code = errorCode(cause);
  const retryAfterSeconds = cause.retryAfterSeconds ?? null;
  switch (code) {
    case "AI_ASSIST_FORBIDDEN": return { kind: "forbidden" };
    case "AI_ASSIST_NOTICE_REQUIRED": return { kind: "notice-required" };
    case "AI_ASSIST_REQUEST_KEY_REUSED": return { kind: "request-key-reused" };
    case "AI_ASSIST_DISABLED": return { kind: "disabled" };
    case "AI_ASSIST_UNAVAILABLE": return { kind: "unavailable" };
    case "AI_ASSIST_TIMEOUT": return { kind: "timeout" };
    case "AI_ASSIST_OUTPUT_REJECTED": return { kind: "output-rejected" };
    case "AI_ASSIST_TEMPLATE_VARIABLE_REJECTED": return { kind: "template-variable-rejected" };
    case "AI_ASSIST_TEMPLATE_NOT_FOUND": return { kind: "template-not-found" };
    case "AI_ASSIST_REPORT_NOT_FOUND": return { kind: "report-not-found" };
    case "AI_ASSIST_BLOCK_NOT_DRAFTABLE": return { kind: "block-not-draftable" };
    case "AI_ASSIST_SOURCE_EMPTY": return { kind: "source-empty" };
    case "AI_ASSIST_INVALID_GLOBAL_BUDGET": return { kind: "invalid-budget" };
    case "AI_ASSIST_RATE_LIMITED": return { kind: "rate-limited", retryAfterSeconds };
    case "AI_ASSIST_DAILY_LIMIT": return { kind: "daily-limit", retryAfterSeconds };
    case "AI_ASSIST_BUDGET_EXHAUSTED": return { kind: "budget-exhausted" };
  }
  if (cause.status === 403) return { kind: "forbidden" };
  if (cause.status === 400) return { kind: "invalid-request" };
  if (cause.status === 429) return { kind: "rate-limited", retryAfterSeconds };
  if (cause.status === 503) return { kind: "unavailable" };
  return { kind: "unknown" };
}

const numericId = (value: string, label: string) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error(`${label} 식별자가 올바르지 않습니다.`);
  return id;
};

const templateNumber = (value: string | null) => {
  if (value === null) return null;
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("템플릿 식별자가 올바르지 않습니다.");
  return id;
};

export function createAiAssistRepository(requester: AiAssistRequester) {
  return {
    async status(signal?: AbortSignal) {
      return parseAiAssistStatus((await requester.request("/v1/ai-assist/status", { signal })).data);
    },
    async acknowledge(noticeVersion: number) {
      await requester.request("/v1/ai-assist/acknowledgement", { method: "PUT", body: { noticeVersion } });
    },
    async draftMessage(input: MessageDraftInput, signal?: AbortSignal) {
      const fallback = input.mode === "ALIMTALK_FALLBACK";
      const rewrite = input.mode === "REWRITE" || input.mode === "SHORTEN";
      const body = {
        requestKey: newRequestKey(),
        mode: input.mode,
        purposeHint: input.purposeHint,
        keyPoints: input.mode === "DRAFT" ? input.keyPoints.trim() : null,
        existingText: rewrite ? input.existingText : null,
        length: input.length,
        tone: input.tone,
        templateId: fallback ? templateNumber(input.templateId) : null,
        allowedVariables: fallback ? [] : [...messageDraftVariables],
      };
      return parseMessageDraftResult((await requester.request("/v1/ai-assist/message-drafts", { method: "POST", body, signal, timeoutMs: 60_000 })).data);
    },
    async draftReport(input: ReportDraftInput, signal?: AbortSignal) {
      // 자료 기간은 비워 서버가 리포트의 지표 기간(없으면 학기 시작부터 오늘)을 쓰게 한다.
      const body = {
        requestKey: newRequestKey(),
        enrollmentId: numericId(input.enrollmentId, "수강"),
        semesterId: numericId(input.semesterId, "학기"),
        phase: input.phase,
        from: null,
        through: null,
        sources: [...new Set(input.sources)],
        teacherNote: input.teacherNote.trim() || null,
        blockKeys: input.blockKeys,
      };
      return parseReportDraftResult((await requester.request("/v1/ai-assist/report-drafts", { method: "POST", body, signal, timeoutMs: 60_000 })).data);
    },
    async recordOutcome(requestId: number, outcome: AiAssistOutcome) {
      await requester.request(`/v1/ai-assist/requests/${requestId}/outcome`, { method: "POST", body: { outcome } });
    },
  };
}

export type AiAssistRepository = ReturnType<typeof createAiAssistRepository>;
