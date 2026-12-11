import { expect, test } from "@playwright/test";
import {
  createStudentAccount,
  getStudentAccounts,
  issuePendingStudentAccounts,
  reissueStudentTemporaryPassword,
  updateStudentAccount,
  type StudentAccountRequester,
} from "../../src/entities/account/api/student-account-repository";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";

const account = {
  accountId: 101,
  studentId: 201,
  studentName: "학생 한 명",
  grade: null,
  loginId: "student101",
  status: "ISSUANCE_PENDING",
  lastLoginAt: null,
  instructorName: null,
  version: 3,
};

const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "account", headers: new Headers() });

test("학생 계정 목록은 서버 filter/page와 nullable 값, stable ID/version을 보존한다", async () => {
  let requestedPath = "";
  const requester: StudentAccountRequester = {
    async request<T>(path: string): Promise<ApiResponse<T>> {
      requestedPath = path;
      return response({ items: [account], page: 1, size: 20, totalElements: 21, totalPages: 2 } as T);
    },
  };

  const result = await getStudentAccounts(requester, { keyword: " 학생 ", status: "issuance-pending", page: 1 });

  expect(result).toMatchObject({
    page: 1,
    totalElements: 21,
    items: [{ id: "101", studentId: "201", grade: null, instructorName: null, version: 3, status: "issuance-pending" }],
  });
  const url = new URL(requestedPath, "http://local");
  expect(Object.fromEntries(url.searchParams)).toEqual({ keyword: "학생", status: "ISSUANCE_PENDING", page: "1", size: "20" });
});

test("계정 수정은 accountId/version을 보내고 DB 응답을 매핑한다", async () => {
  let request: { path: string; options?: ApiRequestOptions } | null = null;
  const requester: StudentAccountRequester = {
    async request<T>(path, options): Promise<ApiResponse<T>> {
      request = { path, options };
      return response({ ...account, loginId: "student-new", status: "LOCKED", version: 4 } as T);
    },
  };

  const saved = await updateStudentAccount(requester, { accountId: "101", loginId: "student-new", status: "locked", version: 3 });

  expect(request).toMatchObject({ path: "/v1/accounts/students/101", options: { method: "PUT", body: { loginId: "student-new", status: "LOCKED", version: 3 } } });
  expect(saved).toMatchObject({ id: "101", studentId: "201", status: "locked", version: 4 });
});

test("일괄 발급과 임시 비밀번호 재발급은 cache를 금지하고 secret을 응답에서만 반환한다", async () => {
  const requests: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: StudentAccountRequester = {
    async request<T>(path, options): Promise<ApiResponse<T>> {
      requests.push({ path, options });
      const data = path.endsWith("issue-pending")
        ? { issuedCount: 1, items: [{ accountId: 101, studentId: 201, loginId: "student101", temporaryPassword: "Temporary123", status: "ACTIVE", version: 4 }] }
        : { accountId: 101, temporaryPassword: "Temporary456", status: "ACTIVE", version: 5 };
      return response(data as T);
    },
  };

  const issued = await issuePendingStudentAccounts(requester);
  const reset = await reissueStudentTemporaryPassword(requester, { accountId: "101", version: 4 });

  expect(issued.items[0]).toMatchObject({ accountId: "101", temporaryPassword: "Temporary123" });
  expect(reset).toMatchObject({ accountId: "101", temporaryPassword: "Temporary456" });
  expect(requests).toEqual([
    { path: "/v1/accounts/students/issue-pending", options: expect.objectContaining({ method: "POST", cache: "no-store" }) },
    { path: "/v1/accounts/students/101/temporary-password", options: expect.objectContaining({ method: "POST", body: { version: 4 }, cache: "no-store" }) },
  ]);
});

test("학생 계정 응답의 unsafe ID와 알 수 없는 상태를 거부한다", async () => {
  const requester = (item: unknown): StudentAccountRequester => ({
    async request<T>(): Promise<ApiResponse<T>> {
      return response({ items: [item], page: 0, size: 20, totalElements: 1, totalPages: 1 } as T);
    },
  });

  await expect(getStudentAccounts(requester({ ...account, accountId: "101" }))).rejects.toThrow(expect.objectContaining({ path: expect.stringMatching(/accountId/) }));
  await expect(getStudentAccounts(requester({ ...account, status: "UNKNOWN" }))).rejects.toThrow(expect.objectContaining({ path: expect.stringMatching(/status/) }));
});

test("일괄 발급 응답의 issuedCount와 items 길이가 다르면 계약 위반으로 거부한다", async () => {
  const requester: StudentAccountRequester = {
    async request<T>(): Promise<ApiResponse<T>> {
      return response({
        issuedCount: 2,
        items: [{ accountId: 101, studentId: 201, loginId: "student101", temporaryPassword: "Temporary123", status: "ACTIVE", version: 4 }],
      } as T);
    },
  };

  await expect(issuePendingStudentAccounts(requester)).rejects.toThrow(expect.objectContaining({ path: expect.stringMatching(/issuedCount/) }));
});

test("학생 계정 생성은 학생 ID와 정규화한 아이디를 보내며 응답 비밀번호를 저장하지 않는다", async () => {
  let request: { path: string; options?: ApiRequestOptions } | undefined;
  const requester: StudentAccountRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    request = { path, options };
    return response({ accountId: 101, studentId: 201, loginId: "student-new", temporaryPassword: "012345", status: "ACTIVE", version: 0 } as T);
  } };
  const issued = await createStudentAccount(requester, "201", " Student-New ");
  expect(request).toMatchObject({ path: "/v1/accounts/students/by-student/201", options: { method: "POST", body: { loginId: "student-new" }, cache: "no-store" } });
  expect(issued).toMatchObject({ accountId: "101", studentId: "201", loginId: "student-new", temporaryPassword: "012345" });
});
