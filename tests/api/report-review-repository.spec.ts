import { expect, test } from "@playwright/test";
import { createBatchDrafts, getReportProgress, parseReportEvent, parseReportProgressCounts, parseReviewPolicy, reviewReport, saveReviewPolicy, submitReport } from "../../src/entities/portal-report/review-api";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";

const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "report-review", headers: new Headers() });
const scope = { enrollmentId: "51", semesterId: "101", studentId: "4", phase: "MIDDLE" as const };
const counts = { notStarted: 2, draft: 1, submitted: 1, changesRequested: 1, reviewed: 0, published: 0 };
const item = (enrollmentId: number, extra: Record<string, unknown> = {}) => ({
  enrollmentId, studentId: enrollmentId + 100, studentName: `학생${enrollmentId}`, classId: 3, className: "토요 3시", courseName: "파이썬 기초", dueDate: "2026-10-31",
  reportId: 20 + enrollmentId, status: "SUBMITTED", version: 3, contentSchema: 2, authorName: "강사", submittedAt: "2026-10-20T01:00:00Z", reviewedAt: null, published: false,
  updatedAt: "2026-10-20T01:00:00Z", linkMessageStatus: null, linkMessagedAt: null, ...extra,
});

test("작성 현황은 서버 상태별 개수를 첫 페이지 그대로 쓰고 반 필터와 페이지를 보낸다", async () => {
  const paths: string[] = [];
  const requester = { request: async <T>(path: string) => {
    paths.push(path);
    const page = Number(new URL(path, "http://x").searchParams.get("page"));
    return response({ items: Array.from({ length: page === 0 ? 100 : 5 }, (_, index) => item(page * 100 + index + 1)), counts: page === 0 ? counts : { ...counts, draft: 99 }, total: 105, page, size: 100 }) as ApiResponse<T>;
  } };
  const progress = await getReportProgress(requester, { semesterId: "101", phase: "MIDDLE", classId: "3" });
  expect(paths).toEqual(["/v1/portal-reports?semesterId=101&phase=MIDDLE&page=0&size=100&classId=3", "/v1/portal-reports?semesterId=101&phase=MIDDLE&page=1&size=100&classId=3"]);
  expect(progress.counts).toEqual({ NOT_STARTED: 2, DRAFT: 1, SUBMITTED: 1, CHANGES_REQUESTED: 1, REVIEWED: 0, PUBLISHED: 0 });
  expect(progress).toMatchObject({ total: 105, complete: true });
  expect(progress.rows[0]).toMatchObject({ version: 3, authorName: "강사", dueDate: "2026-10-31", submittedAt: "2026-10-20T01:00:00Z" });
  expect(() => parseReportProgressCounts({ ...counts, reviewed: -1 })).toThrow();
  expect(() => parseReportProgressCounts({ ...counts, published: undefined })).toThrow();
});

test("반 일괄 초안은 숫자 ID만 보내고 만든 수와 이미 있던 수를 읽는다", async () => {
  const calls: { path: string; options?: ApiRequestOptions }[] = [];
  const requester = { request: async <T>(path: string, options?: ApiRequestOptions) => { calls.push({ path, options }); return response({ created: 3, existing: 2, items: [] }) as ApiResponse<T>; } };
  await expect(createBatchDrafts(requester, { semesterId: "101", phase: "BEGINNING", classId: "3" })).resolves.toEqual({ created: 3, existing: 2 });
  expect(calls[0]).toMatchObject({ path: "/v1/portal-reports/batch-drafts", options: { method: "POST", body: { semesterId: 101, phase: "BEGINNING", classId: 3 } } });
  await expect(createBatchDrafts(requester, { semesterId: "101", phase: "BEGINNING", classId: "x" })).rejects.toThrow();
  expect(calls).toHaveLength(1);
});

test("검토 요청과 승인·반려는 기대 version과 결정만 보내고 승인에는 사유를 싣지 않는다", async () => {
  const calls: { path: string; options?: ApiRequestOptions }[] = [];
  const requester = { request: async <T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> => { calls.push({ path, options }); throw new Error("stop"); } };
  await expect(submitReport(requester, scope, 4)).rejects.toThrow("stop");
  await expect(reviewReport(requester, scope, 5, { decision: "APPROVE" })).rejects.toThrow("stop");
  await expect(reviewReport(requester, scope, 5, { decision: "REQUEST_CHANGES", comment: "근거 문장을 고쳐 주세요." })).rejects.toThrow("stop");
  const base = "/v1/portal-reports/enrollments/51/semesters/101/phases/MIDDLE";
  expect(calls.map(call => [call.path, call.options?.method, call.options?.body])).toEqual([
    [`${base}/submit`, "POST", { expectedVersion: 4 }],
    [`${base}/review`, "POST", { expectedVersion: 5, decision: "APPROVE" }],
    [`${base}/review`, "POST", { expectedVersion: 5, decision: "REQUEST_CHANGES", comment: "근거 문장을 고쳐 주세요." }],
  ]);
});

test("상태 이력과 검토 설정은 서버 값을 그대로 읽고 모르는 값은 거부한다", async () => {
  const event = { id: 7, action: "CHANGES_REQUESTED", actorName: "관리자", reportVersion: 5, fromStatus: "SUBMITTED", toStatus: "CHANGES_REQUESTED", comment: "다시 확인", createdAt: "2026-10-21T01:00:00Z" };
  expect(parseReportEvent(event)).toEqual({ ...event, id: "7" });
  expect(parseReportEvent({ ...event, action: "CREATED", fromStatus: null, comment: undefined })).toMatchObject({ fromStatus: null, comment: null });
  expect(() => parseReportEvent({ ...event, action: "DELETED" })).toThrow();
  const policy = { version: 2, phases: [{ phase: "BEGINNING", reviewRequired: false }, { phase: "MIDDLE", reviewRequired: true }, { phase: "ENDING", reviewRequired: false }], updatedByName: "관리자", updatedAt: "2026-10-01T01:00:00Z" };
  expect(parseReviewPolicy(policy)).toEqual(policy);
  expect(parseReviewPolicy({ version: 0, phases: [] })).toMatchObject({ updatedByName: null, updatedAt: null });
  expect(() => parseReviewPolicy({ ...policy, phases: [{ phase: "MIDDLE", reviewRequired: "yes" }] })).toThrow();
  const calls: ApiRequestOptions[] = [];
  const requester = { request: async <T>(_path: string, options?: ApiRequestOptions) => { calls.push(options!); return response({ ...policy, version: 3 }) as ApiResponse<T>; } };
  await expect(saveReviewPolicy(requester, 2, policy.phases as never)).resolves.toMatchObject({ version: 3 });
  expect(calls[0]).toMatchObject({ method: "PUT", body: { version: 2, phases: policy.phases } });
});
