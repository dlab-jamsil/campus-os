import type { ApiClient } from "../../../shared/api/api-client";
import { asArray, asNonNegativeInteger, asRecord, asString } from "../../../shared/api/wire-contract";
import { parseAccountResponseDto } from "../../session/api/auth-dto";
import { mapAuthenticatedAccount, type AuthenticatedAccount } from "../../session/api/auth-mapper";

export type ManagedAccount = AuthenticatedAccount & { version: number };
export type IssuedManagedAccount = { account: ManagedAccount; temporaryPassword: string };
export type CreateManagedAccountInput = { loginId: string; displayName: string; role: "admin" | "teacher" };
export type ManagedAccountTarget = { accountId: string; version: number };
export type ManagedAccountRequester = Pick<ApiClient, "request">;

export const parseManagedAccount = (value: unknown): ManagedAccount => ({
  ...mapAuthenticatedAccount(parseAccountResponseDto(value)),
  version: asNonNegativeInteger(asRecord(value).version, "account.version"),
});
const parseIssued = (value: unknown): IssuedManagedAccount => {
  const row = asRecord(value);
  return { account: parseManagedAccount(row.account), temporaryPassword: asString(row.temporaryPassword, "temporaryPassword") };
};
export async function getManagedAccounts(requester: ManagedAccountRequester, signal?: AbortSignal) {
  const response = await requester.request("/v1/managed-accounts", { signal });
  return asArray(response.data, "accounts").map(parseManagedAccount);
}
export async function createManagedAccount(requester: ManagedAccountRequester, input: CreateManagedAccountInput) {
  const response = await requester.request("/v1/managed-accounts", { method: "POST", cache: "no-store",
    body: { ...input, role: input.role === "admin" ? "ADMIN" : "INSTRUCTOR" } });
  return parseIssued(response.data);
}
const accountPath = (id: string) => {
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) throw new Error("계정 ID가 올바르지 않습니다.");
  return `/v1/managed-accounts/${id}`;
};
export async function changeManagedLoginId(requester: ManagedAccountRequester, input: ManagedAccountTarget & { loginId: string }) {
  const response = await requester.request(`${accountPath(input.accountId)}/login-id`, {
    method: "PUT", body: { loginId: input.loginId, version: input.version },
  });
  return parseManagedAccount(response.data);
}
export async function reissueManagedPassword(requester: ManagedAccountRequester, input: ManagedAccountTarget) {
  const response = await requester.request(`${accountPath(input.accountId)}/temporary-password`, {
    method: "POST", cache: "no-store", body: { version: input.version },
  });
  return parseIssued(response.data);
}
