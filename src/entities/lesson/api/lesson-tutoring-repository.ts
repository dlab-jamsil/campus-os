import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { asArray, asEnum, asId, asIsoInstant, asNonNegativeInteger, asNullableIsoInstant, asRecord, asString } from "../../../shared/api/wire-contract";
import type { LessonTutoringStudent, LessonTutoringEvent, LessonTutoringSession, LessonTutoringTicket } from "../../models";

export type LessonTutoringRequester = { request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> };

const sessionStatuses = ["ACTIVE", "ENDED", "EXPIRED"] as const;
const actorRoles = ["INSTRUCTOR", "STUDENT"] as const;
const eventTypes = ["UPDATE", "AWARENESS"] as const;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const asUuid = (value: unknown, path: string) => {
  const parsed = asString(value, path);
  if (!uuidPattern.test(parsed)) throw new Error(`${path} 값이 올바른 UUID가 아닙니다.`);
  return parsed;
};

export const parseLessonTutoringSession = (value: unknown, path = "response"): LessonTutoringSession => {
  const item = asRecord(value, path);
  return {
    id: asUuid(item.id, `${path}.id`),
    lessonId: String(asId(item.lessonId, `${path}.lessonId`)),
    unitId: String(asId(item.unitId, `${path}.unitId`)),
    studentId: String(asId(item.studentId, `${path}.studentId`)),
    instructorAccountId: item.instructorAccountId == null ? null : String(asId(item.instructorAccountId, `${path}.instructorAccountId`)),
    blockId: asString(item.blockId, `${path}.blockId`),
    status: asEnum(item.status, sessionStatuses, `${path}.status`),
    revision: asNonNegativeInteger(item.revision, `${path}.revision`),
    expiresAt: asIsoInstant(item.expiresAt, `${path}.expiresAt`),
    endedAt: asNullableIsoInstant(item.endedAt, `${path}.endedAt`),
    createdAt: asIsoInstant(item.createdAt, `${path}.createdAt`),
  };
};

export const parseLessonTutoringEvent = (value: unknown, path = "response"): LessonTutoringEvent => {
  const item = asRecord(value, path);
  return {
    sessionId: asUuid(item.sessionId, `${path}.sessionId`),
    revision: asId(item.revision, `${path}.revision`),
    eventId: asUuid(item.eventId, `${path}.eventId`),
    baseRevision: asNonNegativeInteger(item.baseRevision, `${path}.baseRevision`),
    actorAccountId: String(asId(item.actorAccountId, `${path}.actorAccountId`)),
    actorRole: asEnum(item.actorRole, actorRoles, `${path}.actorRole`),
    type: asEnum(item.type, eventTypes, `${path}.type`),
    payload: asString(item.payload, `${path}.payload`),
    createdAt: asIsoInstant(item.createdAt, `${path}.createdAt`),
  };
};

export const parseLessonTutoringSocketMessage = (value: unknown) => {
  const item = asRecord(value, "message");
  const type = asString(item.type, "message.type");
  if (type === "SYNC") {
    return {
      type,
      sessionId: asUuid(item.sessionId, "message.sessionId"),
      revision: asNonNegativeInteger(item.revision, "message.revision"),
      status: asEnum(item.status, sessionStatuses, "message.status"),
      events: asArray(item.events, "message.events").map((event, index) => parseLessonTutoringEvent(event, `message.events[${index}]`)),
    } as const;
  }
  if (type === "ERROR") {
    return { type, code: asString(item.code, "message.code"), message: asString(item.message, "message.message") } as const;
  }
  return parseLessonTutoringEvent(item, "message");
};

export const listLessonTutoringStudents = async (requester: LessonTutoringRequester, lessonId: string, signal: AbortSignal): Promise<LessonTutoringStudent[]> => {
  const response = await requester.request(`/v1/lesson-tutoring/lessons/${encodeURIComponent(lessonId)}/students`, { signal });
  return asArray(response.data, "response").map((value, index) => {
    const path = `response[${index}]`;
    const item = asRecord(value, path);
    return {
      id: String(asId(item.studentId, `${path}.studentId`)),
      name: asString(item.name, `${path}.name`),
      grade: item.grade == null ? "" : asString(item.grade, `${path}.grade`),
    };
  });
};

export const issueLessonTutoringTicket = async (requester: LessonTutoringRequester, sessionId: string): Promise<LessonTutoringTicket> => {
  const response = asRecord((await requester.request(`/v1/lesson-tutoring/sessions/${encodeURIComponent(sessionId)}/tickets`, { method: "POST" })).data);
  const ticket = asString(response.ticket, "response.ticket");
  if (ticket.length < 32 || ticket.length > 128) throw new Error("서버가 올바르지 않은 튜터링 티켓을 반환했습니다.");
  return { ticket, expiresAt: asIsoInstant(response.expiresAt, "response.expiresAt") };
};

const runtimeApiBaseUrl = () => import.meta.env?.VITE_API_BASE_URL?.trim() || "/api";

export const lessonTutoringSocketUrl = (afterRevision: number, baseUrl = runtimeApiBaseUrl(), pageOrigin = globalThis.location?.origin) => {
  if (!pageOrigin) throw new Error("튜터링 연결 주소를 만들 수 없습니다.");
  const url = new URL(baseUrl, pageOrigin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = `${url.pathname.replace(/\/$/, "")}/v1/lesson-tutoring/ws`;
  url.search = new URLSearchParams({ afterRevision: String(Math.max(0, Math.floor(afterRevision))) }).toString();
  return url.toString();
};

export const openLessonTutoringSocket = (ticket: string, afterRevision: number) =>
  new WebSocket(lessonTutoringSocketUrl(afterRevision), ["campus-os-tutoring", `campus-os-ticket.${ticket}`]);

export const openLessonCodeWorkspace = async (requester: LessonTutoringRequester,
  input: { studentId?: string; lessonId: string; unitId: string; blockId: string; initialState: string },
) => parseLessonTutoringSession((await requester.request("/v1/lesson-tutoring/sessions/workspace", {
  method: "POST", body: { ...input, studentId: input.studentId ? asId(Number(input.studentId), "studentId") : undefined,
    lessonId: asId(Number(input.lessonId), "lessonId"), unitId: asId(Number(input.unitId), "unitId") },
})).data);

export const listLessonCodeEvents = async (requester: LessonTutoringRequester, sessionId: string, afterRevision: number) => {
  const response = await requester.request(`/v1/lesson-tutoring/sessions/${encodeURIComponent(sessionId)}/events?afterRevision=${afterRevision}`);
  return asArray(response.data, "response").map((event, index) => parseLessonTutoringEvent(event, `response[${index}]`));
};
