import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import {
  parseMentionableAccountsDto,
  parseOperationLogDto,
  parseOperationLogPageDto,
  parseOperationStudentCandidatePageDto,
  type OperationCategoryDto,
  type OperationTypeDto,
} from "./operation-log-dto";
import {
  mapMentionableAccount,
  mapOperationLog,
  mapOperationLogPage,
  operationCategoryDto,
  operationTypeDto,
  type MentionableAccount,
  type OperationCategory,
  type OperationLog,
  type OperationType,
} from "./operation-log-mapper";

export type OperationRequester = {
  request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>>;
};

export type OperationFilters = {
  from?: string;
  to?: string;
  category?: OperationCategory;
  type?: OperationType;
  studentId?: string;
  unconfirmedOnly?: boolean;
  keyword?: string;
  page?: number;
  size?: number;
};

export type WriteOperationInput = {
  category: OperationCategory;
  type: OperationType;
  content: string;
  relatedStudentId?: string;
  mentionedAccountIds: string[];
  occurredAt?: string;
};

export type OperationStudentCandidate = {
  id: string;
  name: string;
  grade: string;
};

const positiveId = (value: string, label: string) => {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new Error(`${label} 식별자가 올바르지 않습니다.`);
  return parsed;
};

export const getOperationLogs = async (requester: OperationRequester, query: OperationFilters, signal?: AbortSignal) => {
  const params = new URLSearchParams({
    page: String(query.page ?? 0),
    size: String(query.size ?? 20),
  });
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.category) params.set("category", operationCategoryDto[query.category]);
  if (query.type) params.set("type", operationTypeDto[query.type]);
  if (query.studentId) params.set("studentId", String(positiveId(query.studentId, "학생")));
  if (query.unconfirmedOnly) params.set("unconfirmedOnly", "true");
  if (query.keyword?.trim()) params.set("keyword", query.keyword.trim());
  const response = await requester.request(`/v1/operation-logs?${params.toString()}`, { signal });
  return mapOperationLogPage(parseOperationLogPageDto(response.data));
};

export const getMentionableAccounts = async (requester: OperationRequester, signal?: AbortSignal): Promise<MentionableAccount[]> => {
  const response = await requester.request("/v1/operation-logs/mentionables", { signal });
  return parseMentionableAccountsDto(response.data).map(mapMentionableAccount);
};

export const getOperationStudentCandidates = async (
  requester: OperationRequester,
  keyword: string,
  signal?: AbortSignal,
): Promise<OperationStudentCandidate[]> => {
  const params = new URLSearchParams({ page: "0", size: "20" });
  if (keyword.trim()) params.set("keyword", keyword.trim());
  const response = await requester.request(`/v1/operation-logs/students?${params.toString()}`, { signal });
  return parseOperationStudentCandidatePageDto(response.data).items.map((candidate) => ({
    id: String(candidate.studentId),
    name: candidate.name,
    grade: candidate.grade ?? "학년 미등록",
  }));
};

export const writeOperationLog = async (requester: OperationRequester, input: WriteOperationInput): Promise<OperationLog> => {
  const response = await requester.request("/v1/operation-logs", {
    method: "POST",
    body: {
      category: operationCategoryDto[input.category],
      type: operationTypeDto[input.type],
      content: input.content,
      relatedStudentId: input.relatedStudentId ? positiveId(input.relatedStudentId, "학생") : null,
      mentionedAccountIds: input.mentionedAccountIds.map((id) => positiveId(id, "멘션 계정")),
      occurredAt: input.occurredAt,
    },
  });
  return mapOperationLog(parseOperationLogDto(response.data));
};

export const confirmOperationLog = async (requester: OperationRequester, logId: string): Promise<void> => {
  await requester.request(`/v1/operation-logs/${encodeURIComponent(logId)}/confirmations`, { method: "POST" });
};
