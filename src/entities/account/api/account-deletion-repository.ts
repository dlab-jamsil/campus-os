import type { ApiClient } from "../../../shared/api/api-client";
import { asId, asNonNegativeInteger } from "../../../shared/api/wire-contract";

export type AccountDeletionTarget = { accountId: string; version: number };
export async function deleteAccount(requester: Pick<ApiClient, "request">, input: AccountDeletionTarget) {
  const id = asId(Number(input.accountId), "accountId");
  await requester.request(`/v1/accounts/${id}`, { method: "DELETE", body: { version: asNonNegativeInteger(input.version, "version") } });
}
