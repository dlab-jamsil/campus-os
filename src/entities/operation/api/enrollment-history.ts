import type { OperationRequester } from "./operation-log-repository";

export const actions = { ADD: "수강 추가", REMOVE: "수강 제외", TRANSFER: "반 이동", SESSION_ADD: "회차 추가", SESSION_REMOVE: "회차 제외", SESSION_RESTORE: "회차 복구" };
export type HistoryFilters = { student?: string; className?: string; action?: string; date?: string };
export type HistoryItem = {
  key: string; changedAt: string; action: keyof typeof actions; student: string; className: string;
  semester: string; day: string; start: string; sourceClass?: string | null; actor?: string | null;
  effectiveDate: string; onRoster: boolean;
};
export type HistoryLoader = (filters: HistoryFilters, cursor: string | undefined, signal: AbortSignal) => Promise<{ items: HistoryItem[]; nextCursor?: string | null }>;

function validItem(value: unknown): value is HistoryItem {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return ["key","changedAt","student","className","semester","day","start","effectiveDate"].every(key => typeof row[key] === "string")
    && Number.isFinite(Date.parse(String(row.changedAt))) && typeof row.onRoster === "boolean"
    && typeof row.action === "string" && Object.prototype.hasOwnProperty.call(actions, row.action)
    && [row.actor, row.sourceClass].every(field => field == null || typeof field === "string");
}

export async function getEnrollmentHistory(requester: OperationRequester, ...[filters, cursor, signal]: Parameters<HistoryLoader>) {
  const { data } = await requester.request<{items: unknown[]; nextCursor?: string | null}>("/v1/academic/enrollment-history/search", {
    method: "POST", body: { ...filters, cursor }, signal,
  });
  if (!Array.isArray(data?.items) || !data.items.every(validItem) || (data.nextCursor != null &&
    (typeof data.nextCursor !== "string" || !data.nextCursor || data.nextCursor === cursor || !data.items.length))) throw new Error("변경 이력 응답을 확인할 수 없습니다.");
  return { items: data.items, nextCursor: data.nextCursor };
}
