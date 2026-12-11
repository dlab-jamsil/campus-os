import type { ApiClient } from "../../../shared/api/api-client";
import { asArray, asEnum, asId, asIsoInstant, asNullableString, asRecord, asString, parsePageFields } from "../../../shared/api/wire-contract";

const actions = ["CREATED", "LOGIN_ID_CHANGED", "PASSWORD_REISSUED", "ISSUED", "LOCKED", "UNLOCKED", "DELETED"] as const;
export type AccountChange = { id: string; accountId: string; changedById: string; changedByName: string; action: typeof actions[number]; previousLoginId: string | null; loginId: string; createdAt: string };
export type AccountHistoryPage = { items: AccountChange[]; page: number; size: number; totalElements: number; totalPages: number };
export async function getAccountHistory(requester: Pick<ApiClient, "request">, page: number, signal?: AbortSignal): Promise<AccountHistoryPage> {
  const response = await requester.request(`/v1/managed-accounts/history?page=${page}&size=20`, { signal });
  const row = asRecord(response.data);
  return { ...parsePageFields(row, "history"), items: asArray(row.items, "history.items").map((value) => {
    const item = asRecord(value);
    return { id: String(asId(item.id, "change.id")), accountId: String(asId(item.accountId, "change.accountId")),
      changedById: String(asId(item.changedById, "change.changedById")), changedByName: asString(item.changedByName, "change.changedByName"),
      action: asEnum(item.action, actions, "change.action"), previousLoginId: asNullableString(item.previousLoginId, "change.previousLoginId"),
      loginId: asString(item.loginId, "change.loginId"), createdAt: asIsoInstant(item.createdAt, "change.createdAt") };
  }) };
}
