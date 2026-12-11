import { isApiError } from "../../../shared/api/api-error";
import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { parseContactTask, parseContactTaskHistory, type ContactTask, type ContactTaskHistory } from "../contact-task";

export type ContactTaskRequester = {
  request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>>;
};

export type ContactTaskCompletionInput = {
  taskId: string;
  expectedVersion: number;
  // 같은 시도를 다시 보낼 때는 같은 키를 써야 서버가 첫 결과를 돌려준다.
  idempotencyKey: string;
  note?: string | null;
};

export type ContactTaskFailure = "conflict" | "not-target" | "not-found" | "rejected" | "unknown";
// refreshed: 저장 뒤 오늘 명단을 다시 받았는지. 실패하면 화면은 이전 명단을 보여 주고 있다는 뜻이다.
export type ContactCompletionResult = ({ ok: true; task: ContactTask } | { ok: false; failure: ContactTaskFailure }) & { refreshed: boolean };

const errorCode = (cause: unknown) => {
  if (!isApiError(cause)) return "";
  const details = cause.details as { code?: unknown } | undefined;
  return typeof details?.code === "string" ? details.code : "";
};

export const classifyContactTaskFailure = (cause: unknown): ContactTaskFailure => {
  const code = errorCode(cause);
  if (code === "CONTACT_TASK_VERSION_CONFLICT") return "conflict";
  if (code === "CONTACT_TASK_NOT_TARGET") return "not-target";
  if (code === "CONTACT_TASK_NOT_FOUND") return "not-found";
  if (isApiError(cause) && cause.status && cause.status >= 400 && cause.status < 500) return "rejected";
  return "unknown";
};

export const contactTaskFailureMessages: Record<ContactTaskFailure, string> = {
  conflict: "다른 사람이 먼저 기록했습니다.",
  "not-target": "출결이 바뀌어 더 이상 연락 대상이 아닙니다.",
  "not-found": "연락 대상을 찾지 못했거나 담당 범위가 아닙니다.",
  rejected: "연락 완료 기록이 거부되었습니다. 권한과 입력을 확인해 주세요.",
  unknown: "저장 결과를 확인하지 못했습니다. 다시 시도하면 같은 요청으로 확인합니다.",
};

export const newContactIdempotencyKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `contact-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export async function completeContactTask(requester: ContactTaskRequester, input: ContactTaskCompletionInput): Promise<ContactTask> {
  const response = await requester.request(`/v1/contact-tasks/${encodeURIComponent(input.taskId)}/completion`, {
    method: "PUT",
    body: { expectedVersion: input.expectedVersion, note: input.note?.trim() || null, idempotencyKey: input.idempotencyKey },
  });
  return parseContactTask(response.data, "response");
}

export async function getContactTaskHistory(requester: ContactTaskRequester, taskId: string, signal?: AbortSignal): Promise<ContactTaskHistory> {
  const response = await requester.request(`/v1/contact-tasks/${encodeURIComponent(taskId)}/history`, { signal });
  return parseContactTaskHistory(response.data, "response");
}
