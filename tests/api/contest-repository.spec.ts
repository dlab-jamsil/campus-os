import { expect, test } from "@playwright/test";
import { changeContestStatus, collectContestSource, createContestSource, deleteContest, getContestCandidateDiff, getContestCandidates, getContestSources, getContests, publishContestCandidate, rejectContestCandidate, saveContest, saveContestCandidate, type ContestRequester } from "../../src/entities/contest/contest-repository";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";

const contest = { id: 1401, name: "NYPC", organizer: "넥슨", summary: "청소년 대회", fit: "알고리즘 학습자", officialUrl: "https://new.nypc.co.kr/ko/", schedule: ["접수 확인"], preparation: ["기출 풀이"], status: "DRAFT", version: 2, updatedByAccountId: 1, updatedAt: "2026-08-25T01:00:00Z" };
const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "contest", headers: new Headers() });

test("대회 목록은 서버 식별자와 게시 상태를 보존한다", async () => {
  const requester: ContestRequester = { async request<T>(path): Promise<ApiResponse<T>> { expect(path).toBe("/v1/contests"); return response([contest] as T); } };

  await expect(getContests(requester)).resolves.toEqual([{ ...contest, id: "1401", updatedByAccountId: "1" }]);
});

test("대회 저장과 게시 상태 변경은 version을 포함한 운영자 API를 사용한다", async () => {
  const requests: Array<{ path: string; options?: ApiRequestOptions }> = [];
  const requester: ContestRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { requests.push({ path, options }); return response(contest as T); } };
  const draft = { ...contest, id: "1401", updatedByAccountId: "1" };

  await saveContest(requester, draft);
  await changeContestStatus(requester, draft, "publish");

  expect(requests).toEqual([
    { path: "/v1/contests/1401", options: { method: "PUT", body: { name: "NYPC", organizer: "넥슨", summary: "청소년 대회", fit: "알고리즘 학습자", officialUrl: "https://new.nypc.co.kr/ko/", schedule: ["접수 확인"], preparation: ["기출 풀이"], version: 2 } } },
    { path: "/v1/contests/1401/publish", options: { method: "POST", body: { version: 2 } } },
  ]);
});

test("새 대회는 version 없이 POST하고 서버가 발급한 식별자를 사용한다", async () => {
  const requests: Array<{ path: string; options?: ApiRequestOptions }> = [];
  const requester: ContestRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { requests.push({ path, options }); return response({ ...contest, id: 1402, version: 0 } as T); } };

  await expect(saveContest(requester, { name: "신규 대회", organizer: "주최", summary: "요약", fit: "추천 대상", officialUrl: "https://example.com/contest", schedule: ["접수"], preparation: ["자격 확인"], version: 0 })).resolves.toMatchObject({ id: "1402", name: "NYPC", version: 0 });

  expect(requests).toEqual([{
    path: "/v1/contests",
    options: {
      method: "POST",
      body: { name: "신규 대회", organizer: "주최", summary: "요약", fit: "추천 대상", officialUrl: "https://example.com/contest", schedule: ["접수"], preparation: ["자격 확인"] },
    },
  }]);
});

test("대회 삭제는 식별자와 optimistic version을 DELETE 계약에 포함한다", async () => {
  const requests: Array<{ path: string; options?: ApiRequestOptions }> = [];
  const requester: ContestRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { requests.push({ path, options }); return response(undefined as T); } };

  await deleteContest(requester, { id: "1401", version: 2 });

  expect(requests).toEqual([{ path: "/v1/contests/1401?version=2", options: { method: "DELETE" } }]);
});

test("관리자 검수 API는 출처와 후보의 서버 식별자를 보존한다", async () => {
  const source = { id: 31, name: "NYPC 공식", baseUrl: "https://new.nypc.co.kr/", allowedHost: "new.nypc.co.kr", adapterKey: "nypc", parserVersion: "1", active: true, collectionStatus: "SUCCESS", lastAttemptAt: "2026-08-25T01:00:00Z", lastSuccessAt: "2026-08-25T01:00:00Z", lastFailureCode: null, version: 2 };
  const candidate = { id: 41, sourceId: 31, contestId: 1401, sourceUrl: "https://new.nypc.co.kr/notice", contentHash: "a".repeat(64), parserVersion: "1", collectedAt: "2026-08-25T01:00:00Z", name: "NYPC 2026", organizer: "넥슨", summary: "새 공고", fit: "청소년", officialUrl: "https://new.nypc.co.kr/notice", schedule: ["8월 접수"], preparation: ["약관 확인"], status: "PENDING", reviewedByAccountId: null, reviewedAt: null, version: 0 };
  const requester: ContestRequester = { async request<T>(path): Promise<ApiResponse<T>> { return response((path.endsWith("sources") ? [source] : [candidate]) as T); } };

  await expect(getContestSources(requester)).resolves.toEqual([{ ...source, id: "31" }]);
  await expect(getContestCandidates(requester)).resolves.toEqual([{ ...candidate, id: "41", sourceId: "31", contestId: "1401" }]);
});

test("공식 출처 생성은 검증된 adapter preset을 관리자 API에 전송한다", async () => {
  const requests: Array<{ path: string; options?: ApiRequestOptions }> = [];
  const source = { id: 32, name: "KOI 공식 공지", baseUrl: "https://koi.or.kr/", allowedHost: "koi.or.kr", adapterKey: "koi", parserVersion: "koi-v1", active: true, collectionStatus: "NEVER", lastAttemptAt: null, lastSuccessAt: null, lastFailureCode: null, version: 0 };
  const requester: ContestRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { requests.push({ path, options }); return response(source as T); } };

  await expect(createContestSource(requester, { name: "KOI 공식 공지", baseUrl: "https://koi.or.kr/", adapterKey: "koi", parserVersion: "koi-v1", active: true })).resolves.toMatchObject({ id: "32", adapterKey: "koi" });

  expect(requests).toEqual([{ path: "/v1/contests/review/sources", options: { method: "POST", body: { name: "KOI 공식 공지", baseUrl: "https://koi.or.kr/", adapterKey: "koi", parserVersion: "koi-v1", active: true } } }]);
});

test("수집, 비교, 보정, 게시, 제외는 버전 기반 관리자 계약을 사용한다", async () => {
  const requests: Array<{ path: string; options?: ApiRequestOptions }> = [];
  const source = { id: 31, name: "NYPC 공식", baseUrl: "https://new.nypc.co.kr/", allowedHost: "new.nypc.co.kr", adapterKey: "nypc", parserVersion: "1", active: true, collectionStatus: "SUCCESS", lastAttemptAt: null, lastSuccessAt: null, lastFailureCode: null, version: 3 };
  const candidate = { id: 41, sourceId: 31, contestId: null, sourceUrl: "https://new.nypc.co.kr/notice", contentHash: "a".repeat(64), parserVersion: "1", collectedAt: "2026-08-25T01:00:00Z", name: "NYPC 2026", organizer: "넥슨", summary: "새 공고", fit: "청소년", officialUrl: "https://new.nypc.co.kr/notice", schedule: ["8월 접수"], preparation: ["약관 확인"], status: "PENDING", reviewedByAccountId: null, reviewedAt: null, version: 2 };
  const requester: ContestRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { requests.push({ path, options }); if (path.endsWith("collect")) return response({ source, candidate, candidateAvailable: true } as T); if (path.includes("diff")) return response({ candidate, contest: null, changedFields: ["name"], fields: { name: { current: null, candidate: candidate.name, changed: true } } } as T); if (path.endsWith("publish")) return response({ candidate: { ...candidate, status: "PUBLISHED" }, contest } as T); return response(candidate as T); } };
  const input = { ...candidate, id: "41", sourceId: "31", contestId: null, reviewedByAccountId: null };

  await collectContestSource(requester, { id: "31", version: 2 });
  await getContestCandidateDiff(requester, "41", null);
  await saveContestCandidate(requester, input);
  await publishContestCandidate(requester, { candidateId: "41", candidateVersion: 2, contest: null });
  await rejectContestCandidate(requester, input);

  expect(requests.map(({ path, options }) => ({ path, method: options?.method, body: options?.body }))).toEqual([
    { path: "/v1/contests/review/sources/31/collect", method: "POST", body: { version: 2 } },
    { path: "/v1/contests/review/candidates/41/diff", method: undefined, body: undefined },
    { path: "/v1/contests/review/candidates/41", method: "PUT", body: { name: "NYPC 2026", organizer: "넥슨", summary: "새 공고", fit: "청소년", officialUrl: "https://new.nypc.co.kr/notice", schedule: ["8월 접수"], preparation: ["약관 확인"], version: 2 } },
    { path: "/v1/contests/review/candidates/41/publish", method: "POST", body: { candidateVersion: 2, contestId: null, contestVersion: null } },
    { path: "/v1/contests/review/candidates/41/reject", method: "POST", body: { version: 2 } },
  ]);
});
