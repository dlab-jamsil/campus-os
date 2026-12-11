import { expect, test } from "@playwright/test";
import { createClassStudentNote, getClassStudentNote, getClassStudentNotes, updateClassStudentNote, type ClassStudentNoteRequester } from "../../src/entities/schedule/api/class-student-note-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";
import { ApiError } from "../../src/shared/api/api-error";

const response = <T>(data: T, status = 200): ApiResponse<T> => ({ data, status, requestId: "note", headers: new Headers() });
const note = { id: 91, enrollmentId: 46008, classSessionId: 46009, authorAccountId: 2, authorName: "Young", body: "반복문 이해가 좋아졌습니다.", recordedAt: "2026-08-22T03:00:00Z", version: 1 };

test("수업 메모는 enrollment와 session stable ID로 조회·작성한다", async () => {
  const requests: Array<{ path: string; options: unknown }> = [];
  const requester: ClassStudentNoteRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, options });
    return response((options?.method === "POST" ? note : [note]) as T, options?.method === "POST" ? 201 : 200);
  } };
  await expect(getClassStudentNotes(requester, "46008")).resolves.toEqual([expect.objectContaining({ id: "91", enrollmentId: "46008", classSessionId: "46009", version: 1 })]);
  await createClassStudentNote(requester, { enrollmentId: "46008", classSessionId: "46009", body: "반복문 이해가 좋아졌습니다." });
  expect(requests[0].path).toBe("/v1/class-student-notes?enrollmentId=46008");
  expect(requests[1]).toEqual(expect.objectContaining({ path: "/v1/class-student-notes", options: expect.objectContaining({ method: "POST", body: { enrollmentId: 46008, classSessionId: 46009, body: "반복문 이해가 좋아졌습니다." } }) }));
});

test("기존 회차 메모 수정은 note ID와 version을 보낸다", async () => {
  let request: { path: string; options: unknown } | undefined;
  const requester: ClassStudentNoteRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { request = { path, options }; return response({ ...note, body: "수정", version: 2 } as T); } };
  await updateClassStudentNote(requester, { id: "91", version: 1, body: "수정" });
  expect(request).toEqual({ path: "/v1/class-student-notes/91", options: { method: "PUT", body: { version: 1, body: "수정" } } });
});

test("단건 메모 GET은 note ID와 nullable 작성자·회차 및 최신 version을 보존한다", async () => {
  const paths: string[] = [];
  const requester: ClassStudentNoteRequester = { async request<T>(path): Promise<ApiResponse<T>> {
    paths.push(path); return response({ ...note, authorName: null, classSessionId: null, version: 7 } as T);
  } };
  await expect(getClassStudentNote(requester, "91")).resolves.toMatchObject({ id: "91", authorName: null, classSessionId: null, version: 7 });
  expect(paths).toEqual(["/v1/class-student-notes/91"]);
  await expect(getClassStudentNote(requester, "not-an-id")).rejects.toThrow();
  expect(paths).toHaveLength(1);
});

test("단건 메모의 403·404·500은 빈 메모로 바꾸거나 enrollment 목록으로 우회하지 않는다", async () => {
  for (const status of [403, 404, 500]) {
    const paths: string[] = [];
    const requester: ClassStudentNoteRequester = { async request(path) { paths.push(path); throw new ApiError({ kind: "http", status, message: "조회 실패" }); } };
    await expect(getClassStudentNote(requester, "91")).rejects.toMatchObject({ status });
    expect(paths).toEqual(["/v1/class-student-notes/91"]);
  }
});
