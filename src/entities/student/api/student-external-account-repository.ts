import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import {
  parseStudentExternalAccountDto,
  parseStudentExternalAccountPageDto,
} from "./student-external-account-dto";
import { mapStudentExternalAccount } from "./student-external-account-mapper";

export type StudentExternalAccountRequester = {
  request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>>;
};

export type StudentExternalAccountInput = {
  siteName: string;
  loginUrl: string;
  loginId: string;
  accountAlias: string | null;
  passwordResetUrl: string | null;
  internalMemo: string | null;
  lastVerifiedAt: string | null;
  displayOrder: number | null;
};

const root = (studentId: string) =>
  `/v1/students/${encodeURIComponent(studentId)}/external-accounts`;

export const getStudentExternalAccounts = async (
  requester: StudentExternalAccountRequester,
  studentId: string,
  includeInactive: boolean,
  signal?: AbortSignal,
) => {
  const response = await requester.request(
    `${root(studentId)}?includeInactive=${includeInactive}&page=0&size=100`,
    { signal },
  );
  const page = parseStudentExternalAccountPageDto(response.data);
  return { ...page, items: page.items.map(mapStudentExternalAccount) };
};

export const createStudentExternalAccount = async (
  requester: StudentExternalAccountRequester,
  studentId: string,
  input: StudentExternalAccountInput,
) => {
  const response = await requester.request(root(studentId), { method: "POST", body: input });
  return mapStudentExternalAccount(parseStudentExternalAccountDto(response.data));
};

export const updateStudentExternalAccount = async (
  requester: StudentExternalAccountRequester,
  studentId: string,
  accountId: string,
  version: number,
  input: StudentExternalAccountInput & { active: boolean },
) => {
  const response = await requester.request(
    `${root(studentId)}/${encodeURIComponent(accountId)}`,
    { method: "PUT", body: { ...input, displayOrder: input.displayOrder ?? 0, version } },
  );
  return mapStudentExternalAccount(parseStudentExternalAccountDto(response.data));
};

export const deactivateStudentExternalAccount = async (
  requester: StudentExternalAccountRequester,
  studentId: string,
  accountId: string,
  version: number,
) => {
  await requester.request(
    `${root(studentId)}/${encodeURIComponent(accountId)}?version=${version}`,
    { method: "DELETE" },
  );
};
