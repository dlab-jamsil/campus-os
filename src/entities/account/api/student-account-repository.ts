import type { ApiClient, ApiRequestOptions } from "../../../shared/api/api-client";
import { parseStudentAccountIssuanceResponse, parseStudentAccountListResponse, parseStudentAccountResponse, parseTemporaryPasswordResponse } from "./student-account-dto";
import {
  mapIssuedStudentAccount,
  mapStudentAccount,
  mapStudentAccountPage,
  mapTemporaryPassword,
  toStudentAccountStatusDto,
  type IssuedStudentAccount,
  type StudentAccount,
  type StudentAccountPage,
  type StudentAccountStatus,
  type TemporaryPassword,
} from "./student-account-mapper";

export type StudentAccountRequester = Pick<ApiClient, "request">;

export type StudentAccountListQuery = {
  keyword?: string;
  status?: StudentAccountStatus;
  page?: number;
  size?: number;
  signal?: AbortSignal;
};

export type UpdateStudentAccountInput = {
  accountId: string;
  loginId: string;
  status: StudentAccountStatus;
  version: number;
};

export type ReissueStudentTemporaryPasswordInput = {
  accountId: string;
  loginId: string;
  version: number;
};

const toNumericId = (value: string, field: string) => {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new Error(`${field}가 올바르지 않습니다.`);
  return parsed;
};

const sensitiveCommandOptions = (body?: object): ApiRequestOptions => ({
  method: "POST",
  body,
  cache: "no-store",
});

export const getStudentAccounts = async (
  requester: StudentAccountRequester,
  query: StudentAccountListQuery = {},
): Promise<StudentAccountPage> => {
  const parameters = new URLSearchParams();
  const keyword = query.keyword?.trim();
  if (keyword) parameters.set("keyword", keyword);
  if (query.status) parameters.set("status", toStudentAccountStatusDto(query.status));
  parameters.set("page", String(query.page ?? 0));
  parameters.set("size", String(query.size ?? 20));
  const response = await requester.request(`/v1/accounts/students?${parameters}`, { signal: query.signal });
  return mapStudentAccountPage(parseStudentAccountListResponse(response.data));
};

export const issuePendingStudentAccounts = async (
  requester: StudentAccountRequester,
): Promise<{ items: IssuedStudentAccount[]; issuedCount: number }> => {
  const response = await requester.request("/v1/accounts/students/issue-pending", sensitiveCommandOptions());
  const parsed = parseStudentAccountIssuanceResponse(response.data);
  return { items: parsed.items.map(mapIssuedStudentAccount), issuedCount: parsed.issuedCount };
};

export const canCreateStudentAccount = async (requester: StudentAccountRequester, studentId: string, signal: AbortSignal) => {
  const response = await requester.request(`/v1/accounts/students/by-student/${toNumericId(studentId, "학생 ID")}/creation-available`, { signal });
  if (typeof response.data !== "boolean") throw new Error("계정 생성 가능 여부를 확인하지 못했습니다.");
  return response.data;
};

export const getStudentAccount = async (requester: StudentAccountRequester, studentId: string, signal?: AbortSignal): Promise<StudentAccount> => {
  const response = await requester.request(`/v1/accounts/students/by-student/${toNumericId(studentId, "학생 ID")}`, { signal });
  return mapStudentAccount(parseStudentAccountResponse(response.data));
};

export const issueStudentAccount = async (requester: StudentAccountRequester, account: StudentAccount): Promise<IssuedStudentAccount> => {
  const response = await requester.request(`/v1/accounts/students/${toNumericId(account.id, "계정 ID")}/issue`, sensitiveCommandOptions({ version: account.version }));
  const parsed = parseStudentAccountIssuanceResponse({ items: [response.data], issuedCount: 1 });
  return mapIssuedStudentAccount(parsed.items[0]);
};

export const updateStudentAccount = async (
  requester: StudentAccountRequester,
  input: UpdateStudentAccountInput,
): Promise<StudentAccount> => {
  const accountId = toNumericId(input.accountId, "계정 ID");
  const response = await requester.request(`/v1/accounts/students/${accountId}`, {
    method: "PUT",
    body: {
      loginId: input.loginId,
      status: toStudentAccountStatusDto(input.status),
      version: input.version,
    },
  });
  return mapStudentAccount(parseStudentAccountResponse(response.data));
};

export const reissueStudentTemporaryPassword = async (
  requester: StudentAccountRequester,
  input: Pick<ReissueStudentTemporaryPasswordInput, "accountId" | "version">,
): Promise<TemporaryPassword> => {
  const accountId = toNumericId(input.accountId, "계정 ID");
  const response = await requester.request(
    `/v1/accounts/students/${accountId}/temporary-password`,
    sensitiveCommandOptions({ version: input.version }),
  );
  return mapTemporaryPassword(parseTemporaryPasswordResponse(response.data));
};

export const createStudentAccount = async (requester: StudentAccountRequester, studentId: string, loginId: string): Promise<IssuedStudentAccount> => {
  const response = await requester.request(`/v1/accounts/students/by-student/${toNumericId(studentId, "학생 ID")}`, sensitiveCommandOptions({ loginId: loginId.trim().toLowerCase() }));
  const parsed = parseStudentAccountIssuanceResponse({ items: [response.data], issuedCount: 1 });
  return mapIssuedStudentAccount(parsed.items[0]);
};
