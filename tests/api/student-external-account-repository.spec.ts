import { expect, test } from "@playwright/test";
import {
  createStudentExternalAccount,
  deactivateStudentExternalAccount,
  getStudentExternalAccounts,
  updateStudentExternalAccount,
  type StudentExternalAccountRequester,
} from "../../src/entities/student/api/student-external-account-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";

const account = {
  id: 501,
  studentId: 401,
  siteName: "엔트리",
  loginUrl: "https://playentry.org/",
  loginId: "student01",
  accountAlias: "코딩 계정",
  passwordResetUrl: "https://playentry.org/forgot",
  internalMemo: "보호자 요청 시 재설정",
  hasSecret: false,
  lastVerifiedAt: "2026-09-09T01:00:00Z",
  displayOrder: 2,
  active: true,
  version: 3,
  createdAt: "2026-08-25T01:00:00Z",
  updatedAt: "2026-09-09T01:00:00Z",
};

test("외부 학습 계정 목록은 비밀값 없이 stable ID와 정렬 정보를 보존한다", async () => {
  const requester: StudentExternalAccountRequester = { async request<T>(path): Promise<ApiResponse<T>> {
    expect(path).toBe("/v1/students/401/external-accounts?includeInactive=true&page=0&size=100");
    return { data: { items: [account], page: 0, size: 100, totalElements: 1, totalPages: 1 } as T, status: 200, requestId: "accounts", headers: new Headers() };
  } };

  await expect(getStudentExternalAccounts(requester, "401", true)).resolves.toMatchObject({
    items: [{ id: "501", studentId: "401", loginId: "student01", hasSecret: false, displayOrder: 2, version: 3 }],
    totalElements: 1,
  });
});

test("외부 학습 계정 생성·수정·비활성화는 메타정보와 version만 전송한다", async () => {
  const requests: { path: string; method?: string; body?: unknown }[] = [];
  const requester: StudentExternalAccountRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, method: options?.method, body: options?.body });
    if (options?.method === "DELETE") return { data: undefined as T, status: 204, requestId: "delete", headers: new Headers() };
    return { data: account as T, status: options?.method === "POST" ? 201 : 200, requestId: "save", headers: new Headers() };
  } };
  const input = {
    siteName: "엔트리",
    loginUrl: "https://playentry.org/",
    loginId: "student01",
    accountAlias: "코딩 계정",
    passwordResetUrl: "https://playentry.org/forgot",
    internalMemo: "재설정 우선",
    lastVerifiedAt: "2026-09-09T01:00:00Z",
    displayOrder: 2,
  };

  await createStudentExternalAccount(requester, "401", input);
  await updateStudentExternalAccount(requester, "401", "501", 3, { ...input, active: true });
  await deactivateStudentExternalAccount(requester, "401", "501", 4);

  expect(requests).toEqual([
    { path: "/v1/students/401/external-accounts", method: "POST", body: input },
    { path: "/v1/students/401/external-accounts/501", method: "PUT", body: { ...input, active: true, version: 3 } },
    { path: "/v1/students/401/external-accounts/501?version=4", method: "DELETE", body: undefined },
  ]);
  expect(JSON.stringify(requests)).not.toContain("password\"");
  expect(JSON.stringify(requests)).not.toContain("secret");
  expect(JSON.stringify(requests)).not.toContain("token");
});

test("외부 학습 계정 응답의 링크는 HTTP(S) 주소만 허용한다", async () => {
  const requester: StudentExternalAccountRequester = { async request<T>(): Promise<ApiResponse<T>> {
    return {
      data: {
        items: [{ ...account, loginUrl: "javascript:alert(1)" }],
        page: 0,
        size: 100,
        totalElements: 1,
        totalPages: 1,
      } as T,
      status: 200,
      requestId: "unsafe-account",
      headers: new Headers(),
    };
  } };

  await expect(getStudentExternalAccounts(requester, "401", true)).rejects.toThrow(expect.objectContaining({ expected: "HTTP(S) URL" }));
});
