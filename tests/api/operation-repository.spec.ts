import { expect, test } from "@playwright/test";
import { confirmOperationLog, getMentionableAccounts, getOperationLogs, getOperationStudentCandidates, writeOperationLog, type OperationRequester } from "../../src/entities/operation/api/operation-log-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";
import { parseOperationLogDto } from "../../src/entities/operation/api/operation-log-dto";

const response = <T>(data: T, status = 200): ApiResponse<T> => ({ data, status, requestId: "operation-request", headers: new Headers() });
const log = { id: 91, version: 2, category: "NOTICE", type: "INSTRUCTOR_HANDOFF", content: "다음 수업 전 확인", authorAccountId: 1, authorName: "관리자", relatedStudentId: 4, relatedStudentName: "학생 A", mentionedAccountIds: [2], mentionedAccounts: [{ accountId: 2, displayName: "담당 강사", confirmedAt: null }], confirmedAt: null, canEdit: true, canConfirm: true, occurredAt: "2026-08-21T01:00:00Z", createdAt: "2026-08-21T01:01:00Z" };

test("운영기록 목록은 서버 pagination과 filter/count 범위를 보존한다", async () => {
  let path = "";
  const requester: OperationRequester = { async request<T>(requestedPath): Promise<ApiResponse<T>> { path = requestedPath; return response({ items: [log], page: 1, size: 20, totalElements: 25, totalPages: 2 } as T); } };
  const result = await getOperationLogs(requester, { from: "2026-08-21", to: "2026-08-21", category: "notice", type: "instructor-handoff", studentId: "4", unconfirmedOnly: true, keyword: "다음", page: 1, size: 20 });
  expect(path).toContain("category=NOTICE"); expect(path).toContain("type=INSTRUCTOR_HANDOFF"); expect(path).toContain("studentId=4"); expect(path).toContain("unconfirmedOnly=true"); expect(path).toContain("page=1");
  expect(result.pagination).toEqual({ page: 1, size: 20, totalElements: 25, totalPages: 2 });
  expect(result.items[0]).toMatchObject({ id: "91", version: 2, student: { id: "4", name: "학생 A" }, mentions: [{ id: "2", name: "담당 강사", confirmedAt: null }] });
});

test("운영기록 작성과 확인은 stable log/student/account ID만 전송한다", async () => {
  const requests: { path: string; options: unknown }[] = [];
  const requester: OperationRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { requests.push({ path, options }); return path.endsWith("/confirmations") ? response(undefined as T, 204) : response(log as T, 201); } };
  await writeOperationLog(requester, { category: "notice", type: "instructor-handoff", content: " 다음 수업 전 확인 ", relatedStudentId: "4", mentionedAccountIds: ["2"] });
  await confirmOperationLog(requester, "91");
  expect(requests[0]).toEqual(expect.objectContaining({ path: "/v1/operation-logs", options: expect.objectContaining({ method: "POST", body: expect.objectContaining({ category: "NOTICE", type: "INSTRUCTOR_HANDOFF", relatedStudentId: 4, mentionedAccountIds: [2] }) }) }));
  expect(requests[1]).toEqual({ path: "/v1/operation-logs/91/confirmations", options: { method: "POST" } });
});

test("멘션 대상은 서버 account ID와 역할 snapshot을 사용한다", async () => {
  const requester: OperationRequester = { async request<T>(): Promise<ApiResponse<T>> { return response([{ accountId: 2, displayName: "담당 강사", role: "INSTRUCTOR" }] as T); } };
  await expect(getMentionableAccounts(requester)).resolves.toEqual([{ id: "2", name: "담당 강사", role: "instructor", roleLabel: "강사" }]);
});

test("운영기록 학생 검색은 경량 전용 API와 서버 검색을 사용한다", async () => {
  let path = "";
  const requester: OperationRequester = { async request<T>(requestedPath): Promise<ApiResponse<T>> {
    path = requestedPath;
    return response({ items: [{ studentId: 4, name: "샘플학생01", grade: null }], page: 0, size: 20, totalElements: 1, totalPages: 1 } as T);
  } };
  await expect(getOperationStudentCandidates(requester, "샘플 학생")).resolves.toEqual([
    { id: "4", name: "샘플학생01", grade: "학년 미등록" },
  ]);
  expect(path).toBe("/v1/operation-logs/students?page=0&size=20&keyword=%EC%83%98%ED%94%8C+%ED%95%99%EC%83%9D");
});

test("운영기록 멘션 ID와 snapshot이 어긋나면 계약 오류로 처리한다", () => {
  expect(() => parseOperationLogDto({ ...log, mentionedAccountIds: [3] })).toThrow(expect.objectContaining({ expected: expect.stringMatching(/same unique account IDs/) }));
});

test("본문 수정은 줄바꿈·공백과 expectedVersion을 보존한다", async () => {
  const { editOperationLog } = await import("../../src/entities/operation/api/operation-log-edit");
  let sent: unknown;
  const requester: OperationRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { sent = { path, options }; return response(log as T); } };
  await editOperationLog(requester, { id: "91", content: "  첫 줄\n둘째 줄  ", expectedVersion: 2 });
  expect(sent).toEqual({ path: "/v1/operation-logs/91", options: { method: "PATCH", body: { content: "  첫 줄\n둘째 줄  ", expectedVersion: 2 } } });
});

for (const code of ["OPERATION_LOG_VERSION_CONFLICT", "OPERATION_LOG_CONFIRMED"]) test(`${code}는 409 current를 검증하여 복구 정보로 전달한다`, async () => {
  const { editOperationLog, OperationConflictError } = await import("../../src/entities/operation/api/operation-log-edit");
  const { ApiError } = await import("../../src/shared/api/api-error");
  const requester: OperationRequester = { async request() { throw new ApiError({ kind: "http", message: "changed", status: 409, details: { code, message: "changed", current: { ...log, version: 3, canEdit: code !== "OPERATION_LOG_CONFIRMED" } } }); } };
  await expect(editOperationLog(requester, { id: "91", content: "수정", expectedVersion: 2 })).rejects.toMatchObject({ current: { version: 3 }, confirmed: code === "OPERATION_LOG_CONFIRMED" });
  await expect(editOperationLog(requester, { id: "91", content: "수정", expectedVersion: 2 })).rejects.toBeInstanceOf(OperationConflictError);
});

test("수정 이력은 페이지와 UTC 편집 시각을 검증한다", async () => {
  const { getOperationHistory } = await import("../../src/entities/operation/api/operation-log-edit");
  let path = "";
  const entry = { id: 1, beforeContent: "전", afterContent: "후", beforeVersion: 1, afterVersion: 2, editorAccountId: 1, editorName: "관리자", editedAt: "2026-12-05T01:00:00Z" };
  const requester: OperationRequester = { async request<T>(value): Promise<ApiResponse<T>> { path = value; return response({ items: [entry], page: 1, size: 20, totalElements: 21, totalPages: 2 } as T); } };
  await expect(getOperationHistory(requester, "91", 1)).resolves.toMatchObject({ items: [entry], totalPages: 2 });
  expect(path).toBe("/v1/operation-logs/91/history?page=1&size=20");
});
