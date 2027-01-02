import { expect, test } from "@playwright/test";
import {
  openLessonCodeWorkspace,
  issueLessonTutoringTicket,
  lessonTutoringSocketUrl,
  listLessonCodeEvents,
  listLessonTutoringStudents,
  parseLessonTutoringSocketMessage,
  type LessonTutoringRequester,
} from "../../src/entities/lesson/api/lesson-tutoring-repository";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";

const session = {
  id: "421e838f-0a1c-4e31-9430-d6ecab0371f8",
  lessonId: 201,
  unitId: 401,
  studentId: 4,
  instructorAccountId: 2,
  blockId: "code-1",
  status: "ACTIVE",
  revision: 3,
  expiresAt: "2026-09-10T06:00:00Z",
  endedAt: null,
  createdAt: "2026-09-10T04:00:00Z",
};
const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "tutoring", headers: new Headers() });

test("학생 코드 연결은 작업 공간과 일회용 ticket 및 변경 이력을 사용한다", async () => {
  const requests: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: LessonTutoringRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, options });
    if (path.endsWith("/tickets")) return response({ ticket: "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG", expiresAt: "2026-09-10T04:01:00Z" } as T);
    if (path.includes("/events?")) return response([] as T);
    return response({ ...session, instructorAccountId: null } as T);
  } };

  await expect(openLessonCodeWorkspace(requester, { studentId: "4", lessonId: "201", unitId: "401", blockId: "code-1", initialState: "AQID" }))
    .resolves.toMatchObject({ id: session.id, lessonId: "201", unitId: "401", studentId: "4", instructorAccountId: null, revision: 3 });
  await expect(issueLessonTutoringTicket(requester, session.id)).resolves.toMatchObject({ expiresAt: "2026-09-10T04:01:00Z" });
  await expect(listLessonCodeEvents(requester, session.id, 3)).resolves.toEqual([]);
  expect(requests).toEqual([
    { path: "/v1/lesson-tutoring/sessions/workspace", options: { method: "POST", body: { studentId: 4, lessonId: 201, unitId: 401, blockId: "code-1", initialState: "AQID" } } },
    { path: `/v1/lesson-tutoring/sessions/${session.id}/tickets`, options: { method: "POST" } },
    { path: `/v1/lesson-tutoring/sessions/${session.id}/events?afterRevision=3`, options: undefined },
  ]);
});

test("WebSocket 주소에는 ticket을 넣지 않고 누락 revision만 포함한다", () => {
  const url = lessonTutoringSocketUrl(12, "/api", "https://preview.example.pages.dev");
  expect(url).toBe("wss://preview.example.pages.dev/api/v1/lesson-tutoring/ws?afterRevision=12");
  expect(url).not.toContain("ticket");
  expect(lessonTutoringSocketUrl(0, "http://127.0.0.1:18080/api", "http://127.0.0.1:4173"))
    .toBe("ws://127.0.0.1:18080/api/v1/lesson-tutoring/ws?afterRevision=0");
});

test("WebSocket SYNC와 Yjs 이벤트 envelope를 엄격히 해석한다", () => {
  const event = {
    sessionId: session.id,
    revision: 1,
    eventId: "325d52ca-0fc5-4e5d-9657-1c523069528e",
    baseRevision: 0,
    actorAccountId: 2,
    actorRole: "INSTRUCTOR",
    type: "UPDATE",
    payload: "AQID",
    createdAt: "2026-09-10T04:00:01Z",
  };
  expect(parseLessonTutoringSocketMessage({ type: "SYNC", sessionId: session.id, revision: 1, status: "ACTIVE", events: [event] }))
    .toMatchObject({ type: "SYNC", revision: 1, events: [{ eventId: event.eventId, actorAccountId: "2" }] });
  expect(parseLessonTutoringSocketMessage(event)).toMatchObject({ type: "UPDATE", sessionId: session.id });
  expect(parseLessonTutoringSocketMessage({ type: "ERROR", code: "LESSON_TUTORING_REVISION_AHEAD", message: "다시 동기화해 주세요." }))
    .toEqual({ type: "ERROR", code: "LESSON_TUTORING_REVISION_AHEAD", message: "다시 동기화해 주세요." });
});

test("학생 코드 작업 공간은 학생 ID를 추정하지 않고 nullable 교사 ID를 받는다", async () => {
  const requests: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: LessonTutoringRequester = { async request<T>(path, options) {
    requests.push({ path, options }); return response({ ...session, instructorAccountId: null } as T);
  } };
  const workspace = await openLessonCodeWorkspace(requester, { lessonId: "201", unitId: "401", blockId: "code-1", initialState: "AQID" });
  expect(workspace.instructorAccountId).toBeNull();
  expect(requests[0]).toMatchObject({ path: "/v1/lesson-tutoring/sessions/workspace", options: { method: "POST", body: { lessonId: 201, unitId: 401, initialState: "AQID" } } });
  expect((requests[0].options?.body as { studentId?: number }).studentId).toBeUndefined();
});

test("교안별 담당 학생은 학년이 없어도 조회하며 잘못된 번호는 거부한다", async () => {
  const signal = new AbortController().signal;
  const students = [{ studentId: 4, name: "예시학생", grade: null }, { studentId: 7, name: "다른학생" }];
  const requester: LessonTutoringRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    expect(path).toBe("/v1/lesson-tutoring/lessons/201/students");
    expect(options?.signal).toBe(signal);
    return response(students as T);
  } };
  expect(await listLessonTutoringStudents(requester, "201", signal)).toEqual([
    { id: "4", name: "예시학생", grade: "" }, { id: "7", name: "다른학생", grade: "" },
  ]);
  students[0].studentId = -1;
  await expect(listLessonTutoringStudents(requester, "201", signal)).rejects.toThrow();
});
