import type { Page, Route } from "@playwright/test";

/** 작성 도우미 모의 API. 실제 공급자·발송 없이 상태·초안·사용 결과를 흉내 낸다. */
export type AiAssistMockOptions = {
  status?: Partial<{ enabled: boolean; providerReady: boolean; purposes: string[]; remainingToday: number; campusBudgetState: string; noticeAcknowledged: boolean }>;
  statusFailure?: number;
  /** 초안 요청마다 순서대로 쓸 응답. 비어 있으면 성공 응답을 만든다. */
  draftResponses?: Array<{ status: number; code?: string; retryAfter?: number; delayMs?: number } | "abort">;
  /** 리포트 초안 요청마다 순서대로 쓸 응답. 200이면 블록별 경고·누락만 바꾼다. 비어 있으면 성공 응답을 만든다. */
  reportResponses?: Array<ReportMockResponse>;
};
export type ReportMockResponse =
  | { status: 200; warnings?: string[]; omitted?: string[]; text?: string }
  | { status: number; code?: string; retryAfter?: number; delayMs?: number };

/** 리포트 블록 key별 초안 종류. 모의 양식의 key를 따른다. */
const reportKind = (key: string) => key === "strengths" ? "STRENGTH" : key === "improvements" ? "IMPROVEMENT" : "TEXT";
export const reportDraftText: Record<string, string> = {
  TEXT: "한 학기 동안 반복문으로 그림을 그리는 과제를 끝까지 완성했어요. 막히는 부분은 스스로 오류를 찾아 고치는 모습이 늘었어요.",
  STRENGTH: "반복되는 동작을 찾아 반복문으로 줄이는 방법을 스스로 떠올렸어요.",
  IMPROVEMENT: "조건이 둘 이상일 때는 표로 경우를 먼저 정리한 뒤 코드를 쓰도록 지도할게요.",
};

export type AiAssistCalls = {
  acknowledgements: unknown[];
  drafts: Record<string, unknown>[];
  reportDrafts: Record<string, unknown>[];
  outcomes: { id: string; body: unknown }[];
};

const draftContent = [
  "{{guardian}}님, {{student}} 학생의 12월 31일 수업은 휴강입니다. 보강은 1월 3일 토요일 10시에 진행합니다.",
  "{{guardian}}님, 12월 31일 수업은 쉬고 1월 3일(토) 10시에 보강합니다.",
];

export async function installAiAssist(page: Page, options: AiAssistMockOptions = {}) {
  const calls: AiAssistCalls = { acknowledgements: [], drafts: [], reportDrafts: [], outcomes: [] };
  const status = { enabled: true, providerReady: true, purposes: ["MESSAGE_DRAFT", "MESSAGE_REWRITE", "ALIMTALK_FALLBACK"], remainingToday: 27, campusBudgetState: "OK", noticeVersion: 1, noticeAcknowledged: false, ...options.status };
  const queue = [...(options.draftResponses ?? [])];
  const reportQueue = [...(options.reportResponses ?? [])];
  let requestId = 9120;
  await page.route("**/api/v1/ai-assist/**", async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/status")) {
      if (options.statusFailure) return route.fulfill({ status: options.statusFailure, json: {} });
      return route.fulfill({ json: status });
    }
    if (path.endsWith("/acknowledgement")) {
      calls.acknowledgements.push(request.postDataJSON());
      status.noticeAcknowledged = true;
      return route.fulfill({ status: 204, body: "" });
    }
    const outcome = path.match(/\/requests\/(\d+)\/outcome$/);
    if (outcome) {
      calls.outcomes.push({ id: outcome[1], body: request.postDataJSON() });
      return route.fulfill({ status: 204, body: "" });
    }
    if (path.endsWith("/message-drafts")) {
      const body = request.postDataJSON() as Record<string, unknown>;
      calls.drafts.push(body);
      const next = queue.shift();
      if (next === "abort") return route.abort("internetdisconnected");
      if (next?.delayMs) await new Promise(resolve => setTimeout(resolve, next.delayMs));
      if (next && next.status !== 200) {
        const headers: Record<string, string> = next.retryAfter ? { "Retry-After": String(next.retryAfter) } : {};
        return route.fulfill({ status: next.status, headers, json: { status: next.status, code: next.code ?? "", message: "", fieldErrors: {} } });
      }
      status.remainingToday = Math.max(0, status.remainingToday - 1);
      requestId += 1;
      const contents = body.mode === "ALIMTALK_FALLBACK" ? ["#{학생이름} 학생 수업 안내 문자입니다."] : body.mode === "SHORTEN" ? [draftContent[1]] : draftContent;
      return route.fulfill({ json: {
        requestId,
        drafts: contents.map((content, index) => ({ content, bytes: index === 0 ? 148 : 84, messageType: index === 0 ? "LMS" : "SMS", variables: ["guardian", "student"], warnings: index === 0 ? ["NUMBER_NOT_IN_SOURCE"] : [] })),
        warnings: ["INPUT_REDACTED"],
        remainingToday: status.remainingToday,
      } });
    }
    if (path.endsWith("/report-drafts")) {
      const body = request.postDataJSON() as Record<string, unknown>;
      calls.reportDrafts.push(body);
      const next = reportQueue.shift();
      if (next && "delayMs" in next && next.delayMs) await new Promise(resolve => setTimeout(resolve, next.delayMs));
      if (next && next.status !== 200) {
        const failure = next as { status: number; code?: string; retryAfter?: number };
        const headers: Record<string, string> = failure.retryAfter ? { "Retry-After": String(failure.retryAfter) } : {};
        return route.fulfill({ status: failure.status, headers, json: { status: failure.status, code: failure.code ?? "", message: "", fieldErrors: {} } });
      }
      const success = (next ?? { status: 200 }) as { warnings?: string[]; omitted?: string[]; text?: string };
      status.remainingToday = Math.max(0, status.remainingToday - 1);
      requestId += 1;
      const keys = body.blockKeys as string[];
      const omitted = keys.filter(key => success.omitted?.includes(key));
      return route.fulfill({ json: {
        requestId,
        blocks: keys.filter(key => !omitted.includes(key)).map(key => ({ key, kind: reportKind(key), text: success.text ?? reportDraftText[reportKind(key)], warnings: success.warnings ?? [] })),
        omitted: omitted.map(key => ({ key, violations: ["BANNED_TERM"] })),
        sourcesUsed: [...(body.sources as string[]).filter(source => source !== "ASSESSMENT"), ...(body.teacherNote ? ["TEACHER_NOTE"] : [])],
        warnings: body.teacherNote ? ["INPUT_REDACTED"] : [],
        remainingToday: status.remainingToday,
      } });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  return calls;
}
