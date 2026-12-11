import { expect, test } from "@playwright/test";
import { createClassLog, getClassLog, getClassLogStudentNote, getMissingClassLogs, parseClassLog, parseMissingClassLogs, updateClassLog } from "../../src/entities/class-log/api/class-log-repository";
import type { AuthenticatedRequester } from "../../src/entities/schedule/api/schedule-repository";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";
import { ApiError } from "../../src/shared/api/api-error";
import { classLogResponse, classStudentNoteResponse, missingSession } from "../e2e/support/teacher-home-mock";

const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "class-log-test", headers: new Headers() });
test("수업 기록 생성·수정은 실제 API와 원자적 선택 입력 계약을 사용한다", async () => {
  const calls: Array<{ path: string; options?: ApiRequestOptions }> = [];
  const requester: AuthenticatedRequester = { async request<T>(path: string, options?: ApiRequestOptions) { calls.push({ path, options }); return response(classLogResponse as T); } };
  await createClassLog(requester, "46009", { clientSubmissionId: classLogResponse.clientSubmissionId, progress: "단계 2", body: "기록", studentNotes: [{ enrollmentId: "46008", body: "학생 메모" }], deskHandoff: "전달" });
  await updateClassLog(requester, "46009", { progress: "단계 3", body: "수정", version: 0 });
  expect(calls).toEqual([
    { path: "/v1/class-logs/sessions/46009", options: { method: "POST", body: { clientSubmissionId: classLogResponse.clientSubmissionId, progress: "단계 2", body: "기록", studentNotes: [{ enrollmentId: 46008, body: "학생 메모" }], deskHandoff: "전달" } } },
    { path: "/v1/class-logs/sessions/46009", options: { method: "PUT", body: { progress: "단계 3", body: "수정", version: 0 } } },
  ]);
});
test("nullable 연결과 미작성 회차의 실제 시각·페이지를 보존한다", async () => {
  expect(parseClassLog(classLogResponse)).toMatchObject({ sessionId: "46009", operationLogId: null, studentNotes: [], authorAccountId: "2" });
  const page = { items: [missingSession], page: 1, size: 20, totalElements: 21, totalPages: 2 };
  expect(parseMissingClassLogs(page)).toMatchObject({ items: [{ date: "2026-08-22", endsAt: "12:00:00", endedAt: "2026-08-22T03:00:00Z", timezone: "Asia/Seoul" }], page: 1 });
  let path = "";
  const requester: AuthenticatedRequester = { async request<T>(url: string) { path = url; return response(page as T); } };
  await getMissingClassLogs(requester, { from: "2026-08-01", to: "2026-08-22", page: 1 });
  expect(path).toBe("/v1/class-logs/missing?from=2026-08-01&to=2026-08-22&page=1&size=20");
  expect(() => parseMissingClassLogs({ ...page, items: [{ ...missingSession, endsAt: "25:00:00" }] })).toThrow();
  expect(() => parseClassLog({ ...classLogResponse, clientSubmissionId: "not-a-uuid" })).toThrow();
  expect(() => parseClassLog({ ...classLogResponse, sessionId: Number.MAX_SAFE_INTEGER + 1 })).toThrow();
});
test("기록 없음 404와 권한·서버 오류를 구분한다", async () => {
  const requester = (status: number): AuthenticatedRequester => ({ async request() { throw new ApiError({ kind: "http", status, message: "error" }); } });
  expect(await getClassLog(requester(404), "46009")).toBeNull();
  await expect(getClassLog(requester(403), "46009")).rejects.toMatchObject({ status: 403 });
  await expect(getClassLog(requester(500), "46009")).rejects.toMatchObject({ status: 500 });
});

test("종료 수강의 연결 메모는 noteId로 읽고 다른 회차·수강 응답을 거부한다", async () => {
  const paths: string[] = [];
  let data = { ...classStudentNoteResponse, authorName: null };
  const requester: AuthenticatedRequester = { async request<T>(path: string) { paths.push(path); return response(data as T); } };
  const link = { noteId: "100", enrollmentId: "46018", sessionId: "46009" };
  await expect(getClassLogStudentNote(requester, link)).resolves.toMatchObject({ id: "100", body: classStudentNoteResponse.body, version: 2, authorName: null });
  expect(paths).toEqual(["/v1/class-student-notes/100"]);
  for (const wrong of [{ id: 101 }, { enrollmentId: 99999 }, { classSessionId: 46010 }]) {
    data = { ...classStudentNoteResponse, authorName: null, ...wrong };
    await expect(getClassLogStudentNote(requester, link)).rejects.toMatchObject({ expected: "note linked to this session and enrollment" });
  }
});
