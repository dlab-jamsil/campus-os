import type { Page, Route } from "@playwright/test";

/** 운영 도우미 모의 API. 실제 공급자·출결 변경 없이 대화·확인 응답을 차례로 돌려준다. 이름은 모두 가상이다. */
export type MockReply = { turn: Record<string, unknown> } | { status: number; code: string } | { status: 409; stale: Record<string, unknown> };
export type OpsAssistantMockOptions = {
  status?: { enabled: boolean; noticeAcknowledged: boolean };
  statusCode?: number;
  /** 메시지 요청마다 순서대로 쓸 답. */
  replies?: MockReply[];
  /** 확인 요청마다 순서대로 쓸 답. 비어 있으면 실행 완료를 돌려준다. */
  confirms?: MockReply[];
};

export type OpsAssistantCalls = {
  status: number;
  conversations: number;
  messages: Record<string, unknown>[];
  confirms: { actionId: string; body: Record<string, unknown> }[];
  cancels: string[];
  deletes: string[];
  acknowledgements: unknown[];
};

const iso = "2026-08-22T01:30:00Z";
let actionSeq = 52;

export function actionCard(overrides: Record<string, unknown> = {}) {
  return {
    id: actionSeq++, tool: "propose_planned_absence", status: "PROPOSED",
    title: "가상바다 학생을 결석 예정으로 등록할까요?",
    description: "파이썬 기초 · 토요 파이썬 10:00 · 8/29(토) 10:00\n당일 출결 화면에 결석 예정으로 표시됩니다. 보강과 보호자 알림은 실제 결석을 기록할 때 생깁니다.",
    confirmLabel: "결석 예정 등록", studentLabel: "가상바다", date: "2026-08-29", startsAt: "10:00",
    className: "토요 파이썬 10:00", courseName: "파이썬 기초", reason: null, expiresAt: "2026-08-22T01:40:00Z",
    ...overrides,
  };
}

let turnSeq = 40;
export function assistantTurn(overrides: Record<string, unknown> = {}) {
  return { id: turnSeq++, role: "ASSISTANT", clientMessageId: null, text: "아래 내용을 확인하고 버튼을 눌러야 실행됩니다.", choices: null, action: null, notices: [], errorCode: null, fallbackLink: null, createdAt: iso, ...overrides };
}

export const proposal = (overrides: Record<string, unknown> = {}) => ({ turn: assistantTurn({ action: actionCard(overrides) }) });

export async function installOpsAssistant(page: Page, options: OpsAssistantMockOptions = {}) {
  const calls: OpsAssistantCalls = { status: 0, conversations: 0, messages: [], confirms: [], cancels: [], deletes: [], acknowledgements: [] };
  const status = { ...(options.status ?? { enabled: true, noticeAcknowledged: true }) };
  const replies = [...(options.replies ?? [])];
  const confirms = [...(options.confirms ?? [])];
  const cards = new Map<string, Record<string, unknown>>();
  const remember = (turn: Record<string, unknown>) => { const action = turn.action as Record<string, unknown> | null; if (action) cards.set(String(action.id), action); };
  const fail = (route: Route, statusCode: number, code: string) => route.fulfill({ status: statusCode, json: { status: statusCode, code, message: "", fieldErrors: {}, timestamp: iso } });

  await page.route("**/api/v1/ai-assist/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/status")) return route.fulfill({ json: { enabled: true, providerReady: true, purposes: [], remainingToday: 10, campusBudgetState: "OK", noticeVersion: 3, noticeAcknowledged: status.noticeAcknowledged } });
    if (path.endsWith("/acknowledgement")) { calls.acknowledgements.push(route.request().postDataJSON()); status.noticeAcknowledged = true; return route.fulfill({ status: 204, body: "" }); }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.route("**/api/v1/assistant/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/assistant/status")) { calls.status += 1; return options.statusCode ? fail(route, options.statusCode, "ASSISTANT_FORBIDDEN") : route.fulfill({ json: status }); }
    if (path.endsWith("/assistant/conversations") && request.method() === "POST") {
      calls.conversations += 1;
      return route.fulfill({ status: 201, json: { id: 900 + calls.conversations, createdAt: iso, lastTurnAt: null, expiresAt: "2026-09-21T01:30:00Z", turns: [] } });
    }
    const conversation = path.match(/\/assistant\/conversations\/(\d+)$/);
    if (conversation && request.method() === "DELETE") { calls.deletes.push(conversation[1]); return route.fulfill({ status: 204, body: "" }); }
    if (conversation) return route.fulfill({ json: { id: Number(conversation[1]), createdAt: iso, lastTurnAt: iso, expiresAt: "2026-09-21T01:30:00Z", turns: [...cards.values()].map(action => assistantTurn({ action })) } });
    if (path.endsWith("/messages")) {
      calls.messages.push(request.postDataJSON());
      const next = replies.shift() ?? { turn: assistantTurn({ text: "무엇을 도와드릴까요?" }) };
      if ("turn" in next) { remember(next.turn); return route.fulfill({ json: next.turn }); }
      return fail(route, next.status, "code" in next ? next.code : "");
    }
    const confirm = path.match(/\/actions\/(\d+)\/confirm$/);
    if (confirm) {
      calls.confirms.push({ actionId: confirm[1], body: request.postDataJSON() });
      const next = confirms.shift();
      if (next && "stale" in next) {
        const fresh = next.stale;
        cards.set(confirm[1], { ...cards.get(confirm[1]), status: "STALE" });
        cards.set(String(fresh.id), fresh);
        return route.fulfill({ status: 409, json: { status: "STALE", action: cards.get(confirm[1]), errorCode: "STALE", message: null, newAction: fresh, replayed: false, result: null } });
      }
      if (next && "code" in next) return fail(route, next.status, next.code);
      const executed = { ...cards.get(confirm[1]), status: "EXECUTED" };
      cards.set(confirm[1], executed);
      return route.fulfill({ json: { status: "EXECUTED", action: executed, errorCode: null, message: null, newAction: null, replayed: false, result: { plannedAbsenceId: 7001, created: true, link: "/attendance?date=2026-08-29" } } });
    }
    const cancel = path.match(/\/actions\/(\d+)\/cancel$/);
    if (cancel) {
      calls.cancels.push(cancel[1]);
      const cancelled = { ...cards.get(cancel[1]), status: "CANCELLED" };
      cards.set(cancel[1], cancelled);
      return route.fulfill({ json: { status: "CANCELLED", action: cancelled, errorCode: null, message: null, newAction: null, replayed: false, result: null } });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  return calls;
}
