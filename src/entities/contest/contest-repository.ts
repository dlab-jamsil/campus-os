import type { AuthenticatedRequester } from "../schedule/api/schedule-repository";
import type { ContestCandidate, ContestCandidateDiff, ContestGuide, ContestSource, CreateContestSourceInput, SaveContestCandidateInput, SaveContestInput } from "./contest-guides";

export type ContestRequester = AuthenticatedRequester;
const parse = (value: unknown): ContestGuide => {
  if (!value || typeof value !== "object") throw new Error("대회 정보 형식이 올바르지 않습니다.");
  const item = value as Record<string, unknown>;
  if (typeof item.id !== "number" || typeof item.name !== "string" || typeof item.organizer !== "string" || typeof item.summary !== "string" || typeof item.fit !== "string" || typeof item.officialUrl !== "string" || !Array.isArray(item.schedule) || !Array.isArray(item.preparation) || !["DRAFT", "PUBLISHED", "ENDED"].includes(String(item.status)) || typeof item.version !== "number" || typeof item.updatedByAccountId !== "number" || typeof item.updatedAt !== "string") throw new Error("대회 정보 형식이 올바르지 않습니다.");
  return { id: String(item.id), name: item.name, organizer: item.organizer, summary: item.summary, fit: item.fit, officialUrl: item.officialUrl, schedule: item.schedule.map(String), preparation: item.preparation.map(String), status: item.status as ContestGuide["status"], version: item.version, updatedByAccountId: String(item.updatedByAccountId), updatedAt: item.updatedAt };
};
const body = (input: SaveContestInput) => ({ name: input.name, organizer: input.organizer, summary: input.summary, fit: input.fit, officialUrl: input.officialUrl, schedule: input.schedule, preparation: input.preparation, ...(input.id ? { version: input.version } : {}) });
export const getContests = async (requester: ContestRequester, signal?: AbortSignal) => { const response = await requester.request<unknown>("/v1/contests", { signal }); if (!Array.isArray(response.data)) throw new Error("대회 목록 형식이 올바르지 않습니다."); return response.data.map(parse); };
export const saveContest = async (requester: ContestRequester, input: SaveContestInput) => parse((await requester.request(input.id ? `/v1/contests/${input.id}` : "/v1/contests", { method: input.id ? "PUT" : "POST", body: body(input) })).data);
export const changeContestStatus = async (requester: ContestRequester, input: Pick<ContestGuide, "id" | "version">, action: "publish" | "end") => parse((await requester.request(`/v1/contests/${input.id}/${action}`, { method: "POST", body: { version: input.version } })).data);
export const deleteContest = async (requester: ContestRequester, input: Pick<ContestGuide, "id" | "version">) => {
  await requester.request(`/v1/contests/${input.id}?version=${input.version}`, { method: "DELETE" });
};

const parseSource = (value: unknown): ContestSource => {
  if (!value || typeof value !== "object") throw new Error("대회 수집 출처 형식이 올바르지 않습니다.");
  const item = value as Record<string, unknown>;
  if (typeof item.id !== "number" || typeof item.name !== "string" || typeof item.baseUrl !== "string" || typeof item.allowedHost !== "string" || typeof item.adapterKey !== "string" || typeof item.parserVersion !== "string" || typeof item.active !== "boolean" || !["NEVER", "RUNNING", "SUCCESS", "FAILED"].includes(String(item.collectionStatus)) || typeof item.version !== "number") throw new Error("대회 수집 출처 형식이 올바르지 않습니다.");
  return { ...item, id: String(item.id), collectionStatus: item.collectionStatus as ContestSource["collectionStatus"], lastAttemptAt: typeof item.lastAttemptAt === "string" ? item.lastAttemptAt : null, lastSuccessAt: typeof item.lastSuccessAt === "string" ? item.lastSuccessAt : null, lastFailureCode: typeof item.lastFailureCode === "string" ? item.lastFailureCode : null } as ContestSource;
};
const parseCandidate = (value: unknown): ContestCandidate => {
  if (!value || typeof value !== "object") throw new Error("대회 수집 후보 형식이 올바르지 않습니다.");
  const item = value as Record<string, unknown>;
  if (typeof item.id !== "number" || typeof item.sourceId !== "number" || typeof item.sourceUrl !== "string" || typeof item.contentHash !== "string" || typeof item.parserVersion !== "string" || typeof item.collectedAt !== "string" || typeof item.name !== "string" || typeof item.organizer !== "string" || typeof item.summary !== "string" || typeof item.fit !== "string" || typeof item.officialUrl !== "string" || !Array.isArray(item.schedule) || !Array.isArray(item.preparation) || !["PENDING", "PUBLISHED", "REJECTED"].includes(String(item.status)) || typeof item.version !== "number") throw new Error("대회 수집 후보 형식이 올바르지 않습니다.");
  return { ...item, id: String(item.id), sourceId: String(item.sourceId), contestId: typeof item.contestId === "number" ? String(item.contestId) : null, schedule: item.schedule.map(String), preparation: item.preparation.map(String), status: item.status as ContestCandidate["status"], reviewedByAccountId: typeof item.reviewedByAccountId === "number" ? String(item.reviewedByAccountId) : null, reviewedAt: typeof item.reviewedAt === "string" ? item.reviewedAt : null } as ContestCandidate;
};
const candidateBody = (input: SaveContestCandidateInput) => ({ name: input.name, organizer: input.organizer, summary: input.summary, fit: input.fit, officialUrl: input.officialUrl, schedule: input.schedule, preparation: input.preparation, version: input.version });
export const getContestSources = async (requester: ContestRequester, signal?: AbortSignal) => { const response = await requester.request<unknown>("/v1/contests/review/sources", { signal }); if (!Array.isArray(response.data)) throw new Error("대회 수집 출처 목록 형식이 올바르지 않습니다."); return response.data.map(parseSource); };
export const createContestSource = async (requester: ContestRequester, input: CreateContestSourceInput) => parseSource((await requester.request("/v1/contests/review/sources", { method: "POST", body: input })).data);
export const collectContestSource = async (requester: ContestRequester, input: Pick<ContestSource, "id" | "version">) => {
  const value = (await requester.request<unknown>(`/v1/contests/review/sources/${input.id}/collect`, { method: "POST", body: { version: input.version } })).data;
  if (!value || typeof value !== "object" || !("source" in value)) throw new Error("대회 수집 결과 형식이 올바르지 않습니다.");
  return parseSource((value as Record<string, unknown>).source);
};
export const getContestCandidates = async (requester: ContestRequester, signal?: AbortSignal) => { const response = await requester.request<unknown>("/v1/contests/review/candidates", { signal }); if (!Array.isArray(response.data)) throw new Error("대회 수집 후보 목록 형식이 올바르지 않습니다."); return response.data.map(parseCandidate); };
export const getContestCandidateDiff = async (requester: ContestRequester, candidateId: string, contestId: string | null, signal?: AbortSignal): Promise<ContestCandidateDiff> => {
  const suffix = contestId ? `?contestId=${encodeURIComponent(contestId)}` : "";
  const value = (await requester.request<unknown>(`/v1/contests/review/candidates/${candidateId}/diff${suffix}`, { signal })).data;
  if (!value || typeof value !== "object") throw new Error("대회 후보 비교 형식이 올바르지 않습니다.");
  const item = value as Record<string, unknown>;
  if (!Array.isArray(item.changedFields) || !item.fields || typeof item.fields !== "object") throw new Error("대회 후보 비교 형식이 올바르지 않습니다.");
  return { candidate: parseCandidate(item.candidate), contest: item.contest ? parse(item.contest) : null, changedFields: item.changedFields.map(String), fields: item.fields as ContestCandidateDiff["fields"] };
};
export const saveContestCandidate = async (requester: ContestRequester, input: SaveContestCandidateInput) => parseCandidate((await requester.request(`/v1/contests/review/candidates/${input.id}`, { method: "PUT", body: candidateBody(input) })).data);
export const publishContestCandidate = async (requester: ContestRequester, input: { candidateId: string; candidateVersion: number; contest: Pick<ContestGuide, "id" | "version"> | null }) => {
  const value = (await requester.request<unknown>(`/v1/contests/review/candidates/${input.candidateId}/publish`, { method: "POST", body: { candidateVersion: input.candidateVersion, contestId: input.contest ? Number(input.contest.id) : null, contestVersion: input.contest?.version ?? null } })).data;
  if (!value || typeof value !== "object" || !("candidate" in value)) throw new Error("대회 후보 게시 결과 형식이 올바르지 않습니다.");
  return parseCandidate((value as Record<string, unknown>).candidate);
};
export const rejectContestCandidate = async (requester: ContestRequester, input: Pick<ContestCandidate, "id" | "version">) => parseCandidate((await requester.request(`/v1/contests/review/candidates/${input.id}/reject`, { method: "POST", body: { version: input.version } })).data);
