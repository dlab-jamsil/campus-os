import { expect, test } from "@playwright/test";
import { assistantFailure, createAssistantRepository, parseTurn, safeAppLink, type AssistantRequester } from "../../src/entities/assistant/api/assistant-repository";
import { ApiError } from "../../src/shared/api/api-error";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";

// 이름은 모두 가상이다.
const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "assistant", headers: new Headers() });
const card = { id: 52, tool: "propose_planned_absence", status: "PROPOSED", title: "가상바다 학생을 결석 예정으로 등록할까요?", description: "파이썬 기초 · 토요 파이썬 · 8/29(토) 10:00", confirmLabel: "결석 예정 등록", studentLabel: "가상바다", date: "2026-08-29", startsAt: "10:00:00", className: "토요 파이썬", courseName: "파이썬 기초", reason: null, expiresAt: "2026-08-22T01:40:00Z" };
const turn = { id: 41, role: "ASSISTANT", clientMessageId: null, text: "아래 내용을 확인하고 버튼을 눌러야 실행됩니다.", choices: null, action: card, notices: ["NUMERIC_ID_MASKED"], errorCode: null, fallbackLink: null, createdAt: "2026-08-22T01:30:00Z" };

test("턴은 모르는 행동 상태·안내 코드·오류 코드·추가 필드를 만나도 깨지지 않는다", () => {
  const parsed = parseTurn({ ...turn, futureField: { nested: true }, notices: ["NUMERIC_ID_MASKED", "FUTURE_NOTICE"], errorCode: "ASSISTANT_FUTURE_LIMIT", action: { ...card, status: "ARCHIVED", tool: "propose_future_tool" } });
  expect(parsed.action).toMatchObject({ id: "52", status: "UNKNOWN", tool: "propose_future_tool", startsAt: "10:00" });
  expect(parsed.notices).toEqual(["NUMERIC_ID_MASKED"]);
  expect(parsed.errorCode).toBe("OTHER");
});

test("후보 선택은 선택 세트와 라벨을 읽고 빈 후보는 없는 것으로 본다", () => {
  const choices = { choiceSetId: "cs-1", handle: "학생#1", options: [{ optionKey: "a", label: "가상바다 · 초4" }, { optionKey: "b", label: "가상바다 · 중1" }] };
  expect(parseTurn({ ...turn, action: null, choices }).choices).toEqual({ choiceSetId: "cs-1", options: choices.options });
  expect(parseTurn({ ...turn, action: null, choices: { ...choices, options: [] } }).choices).toBeNull();
});

test("앱 안 경로만 링크로 쓴다", () => {
  expect(safeAppLink("/attendance?date=2026-08-29")).toBe("/attendance?date=2026-08-29");
  for (const value of ["https://example.com/attendance", "//example.com", "javascript:alert(1)", 3, null]) expect(safeAppLink(value)).toBeNull();
});

test("메시지는 text와 selection 중 하나만 보내고 긴 응답 시간을 기다린다", async () => {
  const calls: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: AssistantRequester = {
    async request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> {
      calls.push({ path, options });
      return response(turn as T);
    },
  };
  const repository = createAssistantRepository(requester);
  await repository.sendMessage("901", "id-1", { text: "가상바다 내일 결석 예정" });
  await repository.sendMessage("901", "id-2", { selection: { choiceSetId: "cs-1", optionKey: "b" } });
  expect(calls.map(call => call.options?.body)).toEqual([
    { clientMessageId: "id-1", text: "가상바다 내일 결석 예정" },
    { clientMessageId: "id-2", selection: { choiceSetId: "cs-1", optionKey: "b" } },
  ]);
  expect(calls[0].path).toBe("/v1/assistant/conversations/901/messages");
  expect(calls[0].options?.timeoutMs).toBeGreaterThan(20_000);
});

test("확인 409 중 대상이 바뀐 경우는 새 미리보기를 담은 결과로 돌려주고 다른 409는 오류로 둔다", async () => {
  const stale = { status: "STALE", action: { ...card, status: "STALE" }, errorCode: "STALE", message: null, newAction: { ...card, id: 53 }, replayed: false, result: null };
  let next: unknown = stale;
  const requester: AssistantRequester = {
    async request<T>(): Promise<ApiResponse<T>> {
      throw new ApiError({ kind: "http", status: 409, message: "conflict", details: next });
    },
  };
  const repository = createAssistantRepository(requester);
  await expect(repository.confirmAction("52", "req-1")).resolves.toMatchObject({ status: "STALE", newAction: { id: "53", status: "PROPOSED" } });
  next = { status: 409, code: "ASSISTANT_CONFIRM_RETRY", message: "" };
  const failure = await repository.confirmAction("52", "req-1").catch(assistantFailure);
  expect(failure).toEqual({ kind: "confirm-retry" });
});

test("오류 코드는 화면 안내 종류로만 바꾼다", () => {
  const error = (status: number, code?: string) => new ApiError({ kind: status === 403 ? "forbidden" : "http", status, message: "", details: code ? { code } : {} });
  expect(assistantFailure(error(403, "ASSISTANT_DISABLED"))).toEqual({ kind: "disabled" });
  expect(assistantFailure(error(410, "ASSISTANT_ACTION_EXPIRED"))).toEqual({ kind: "action-expired" });
  expect(assistantFailure(error(409, "ASSISTANT_CHOICE_STALE"))).toEqual({ kind: "choice-stale" });
  expect(assistantFailure(error(404, "ASSISTANT_CONVERSATION_NOT_FOUND"))).toEqual({ kind: "conversation-gone" });
  expect(assistantFailure(error(409, "SOMETHING_NEW"))).toEqual({ kind: "unknown" });
  expect(assistantFailure(new ApiError({ kind: "timeout", message: "" }))).toEqual({ kind: "timeout" });
});
