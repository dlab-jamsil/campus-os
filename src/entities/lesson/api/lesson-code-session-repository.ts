import type { LessonCodeSessionInput, LessonCodeSessionTicket } from "../code-session";
import type { LessonRequester } from "./lesson-material-repository";

export const issueLessonCodeSession = async (requester: LessonRequester, input: LessonCodeSessionInput): Promise<LessonCodeSessionTicket> => {
  if (![input.lessonId, input.unitId].every(value => /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)))) throw new Error("교안 식별자가 올바르지 않습니다.");
  const { unitId, blockId, code, input: stdin, gui, screen } = input;
  const { data } = await requester.request<LessonCodeSessionTicket>(`/v1/lessons/${input.lessonId}/code-sessions`, {
    method: "POST", body: { unitId: Number(unitId), blockId, code, input: stdin, gui, screen },
  });
  if (!data || !/^[A-Za-z0-9_-]{43}$/.test(data.ticket) || data.websocketPath !== "/v1/lesson-code-sessions/ws" || data.expiresInSeconds !== 60) throw new Error("실행 연결을 준비하지 못했습니다.");
  return data;
};

export const codeSessionSocketUrl = (baseUrl = import.meta.env?.VITE_API_BASE_URL?.trim() || "/api", origin = globalThis.location?.origin) => {
  const url = new URL(baseUrl, origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = `${url.pathname.replace(/\/$/, "")}/v1/lesson-code-sessions/ws`;
  url.search = ""; url.hash = "";
  return url.toString();
};
export const openCodeSessionSocket = (ticket: string) => new WebSocket(codeSessionSocketUrl(), ["campus-os-code-v1", `campus-os-code-ticket.${ticket}`]);
