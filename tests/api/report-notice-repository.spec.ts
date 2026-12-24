import { expect, test } from "@playwright/test";
import { getReportNoticeRows, parseReportNoticeRow, sendReportNoticeBatch } from "../../src/entities/portal-report/notice-api";
import { getReportRecipients } from "../../src/entities/portal-report/link-message-api";
import { batchItemOutcome, isNoticeReady, noticeStatusLabel } from "../../src/entities/portal-report/notice-labels";
import { FeedbackSmsRetiredError, isFeedbackSmsRetired } from "../../src/entities/feedback/feedback-retired";
import { ApiError } from "../../src/shared/api/api-error";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";

const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "report-notice", headers: new Headers() });
const item = (enrollmentId: number, extra: Record<string, unknown> = {}) => ({
  enrollmentId, studentId: enrollmentId + 100, studentName: `학생${enrollmentId}`, classId: 3, className: "토요 3시", courseName: "파이썬 기초", dueDate: null,
  reportId: 20 + enrollmentId, status: "PUBLISHED", version: 1, contentSchema: 2, authorName: "강사", submittedAt: null, reviewedAt: null, published: true,
  updatedAt: "2027-05-10T01:00:00Z", linkMessageStatus: null, linkMessagedAt: null, notified: false, ...extra,
});

test("작성 현황의 안내 상태를 읽고 안내 전·안내함·공개 전을 구분한다", () => {
  const ready = parseReportNoticeRow(item(1));
  const sent = parseReportNoticeRow(item(2, { linkMessageStatus: "SENT", linkMessagedAt: "2027-05-11T01:00:00Z", notified: true }));
  const failed = parseReportNoticeRow(item(3, { linkMessageStatus: "FAILED", linkMessagedAt: "2027-05-11T01:00:00Z" }));
  const draft = parseReportNoticeRow(item(4, { reportId: null, status: "NOT_STARTED", published: false }));
  expect([ready, sent, failed, draft].map(isNoticeReady)).toEqual([true, false, true, false]);
  expect([ready, sent, failed, draft].map(noticeStatusLabel)).toEqual(["안내 전", "안내 완료", "발송 실패", "공개 전"]);
  expect(draft.reportId).toBeNull();
  expect(() => parseReportNoticeRow(item(5, { linkMessageStatus: "DELIVERED" }))).toThrow();
  expect(() => parseReportNoticeRow(item(6, { notified: undefined }))).toThrow();
});

test("작성 현황은 모든 페이지를 읽고 유형과 학기를 쿼리로 보낸다", async () => {
  const paths: string[] = [];
  const requester = { request: async <T>(path: string) => { paths.push(path); const page = Number(new URL(path, "http://x").searchParams.get("page")); return response({ items: Array.from({ length: page === 0 ? 100 : 3 }, (_, index) => item(page * 100 + index + 1)), counts: {}, total: 103, page, size: 100 }) as ApiResponse<T>; } };
  const { rows, complete } = await getReportNoticeRows(requester, "101", "MIDDLE");
  expect(rows).toHaveLength(103); expect(complete).toBe(true);
  expect(paths).toEqual(["/v1/portal-reports?semesterId=101&phase=MIDDLE&page=0&size=100", "/v1/portal-reports?semesterId=101&phase=MIDDLE&page=1&size=100"]);
});

test("마지막 반이 페이지 경계에 걸쳐 있어도 그 반 학생을 모두 읽는다", async () => {
  // 1쪽 끝 2명과 2쪽 3명이 같은 4반이다. 페이지 크기만큼 온 쪽에서 멈추지 않고 total까지 읽어야 한다.
  const requester = { request: async <T>(path: string) => { const page = Number(new URL(path, "http://x").searchParams.get("page"));
    const items = page === 0 ? Array.from({ length: 100 }, (_, index) => item(index + 1, { classId: index >= 98 ? 4 : 3 })) : Array.from({ length: 3 }, (_, index) => item(101 + index, { classId: 4 }));
    return response({ items, counts: {}, total: 103, page, size: 100 }) as ApiResponse<T>; } };
  const { rows, complete } = await getReportNoticeRows(requester, "101", "MIDDLE");
  expect(complete).toBe(true);
  expect(rows.filter(row => row.classId === "4").map(row => row.enrollmentId)).toEqual(["99", "100", "101", "102", "103"]);
});

test("total보다 적게 돌아오거나 안전 한도에 걸리면 목록이 불완전하다고 알린다", async () => {
  const short = { request: async <T>(path: string) => { const page = Number(new URL(path, "http://x").searchParams.get("page")); return response({ items: page === 0 ? [item(1), item(2)] : [], counts: {}, total: 5, page, size: 100 }) as ApiResponse<T>; } };
  expect(await getReportNoticeRows(short, "101", "MIDDLE")).toMatchObject({ complete: false });
  let calls = 0;
  const endless = { request: async <T>(path: string) => { calls++; const page = Number(new URL(path, "http://x").searchParams.get("page")); return response({ items: Array.from({ length: 100 }, (_, index) => item(page * 100 + index + 1)), counts: {}, total: 100_000, page, size: 100 }) as ApiResponse<T>; } };
  const capped = await getReportNoticeRows(endless, "101", "MIDDLE");
  expect(capped.complete).toBe(false); expect(calls).toBe(50);
});

test("반을 지정하면 classId를 쿼리로 보낸다", async () => {
  const paths: string[] = [];
  const requester = { request: async <T>(path: string) => { paths.push(path); return response({ items: [item(1)], counts: {}, total: 1, page: 0, size: 100 }) as ApiResponse<T>; } };
  await getReportNoticeRows(requester, "101", "ENDING", { classId: "3" });
  expect(paths).toEqual(["/v1/portal-reports?semesterId=101&phase=ENDING&page=0&size=100&classId=3"]);
});

test("반 전체 보내기는 숫자 ID와 요청 키를 보내고 대상별 결과를 그대로 돌려준다", async () => {
  let sent: ApiRequestOptions | undefined;
  const requester = { request: async <T>(_path: string, options?: ApiRequestOptions) => { sent = options; return response({ queued: 1, alreadyNotified: 0, notPublished: 0, failed: 1, items: [
    { enrollmentId: 11, studentId: 7, studentName: "학생", reportId: 21, result: "QUEUED", errorCode: null, errorMessage: null, linkMessage: { id: 5, status: "PENDING", failureReason: null } },
    { enrollmentId: 12, studentId: 8, studentName: "학생2", reportId: 22, result: "FAILED", errorCode: "PORTAL_REPORT_RECIPIENT_NOT_FOUND", errorMessage: "없음", linkMessage: null },
  ] }) as ApiResponse<T>; } };
  const result = await sendReportNoticeBatch(requester, { semesterId: "1", phase: "ENDING", classId: "3", idempotencyKey: "notice-1", linkExpiresAt: null });
  expect(sent?.body).toEqual({ semesterId: 1, phase: "ENDING", classId: 3, idempotencyKey: "notice-1", linkExpiresAt: null, templateId: null, channelPolicy: null });
  expect(result.items.map(row => [row.result, row.errorCode])).toEqual([["QUEUED", null], ["FAILED", "PORTAL_REPORT_RECIPIENT_NOT_FOUND"]]);
  expect(result.items[0].linkMessage).toEqual({ status: "PENDING", failureReason: null });
});

test("반 전체 결과의 접수 항목은 함께 온 안내 상태를 그대로 따르고 확인 필요는 실패와 따로 센다", () => {
  const queued = (linkMessage: unknown) => ({ enrollmentId: "1", studentName: "학생", result: "QUEUED" as const, errorCode: null, errorMessage: null, linkMessage: linkMessage as never });
  expect(batchItemOutcome(queued({ status: "PENDING", failureReason: null }))).toMatchObject({ label: "발송 중", kind: "pending" });
  expect(batchItemOutcome(queued({ status: "SENT", failureReason: null }))).toMatchObject({ label: "안내 완료", kind: "sent" });
  expect(batchItemOutcome(queued({ status: "FAILED", failureReason: "수신 거부" }))).toMatchObject({ label: "발송 실패", detail: "수신 거부", kind: "failed" });
  const unknown = batchItemOutcome(queued({ status: "UNKNOWN", failureReason: null }));
  expect(unknown).toMatchObject({ label: "확인 필요", kind: "unknown" });
  expect(unknown.detail).toContain("다시 보내지 말고");
  expect(batchItemOutcome({ ...queued(null), result: "ALREADY_NOTIFIED" })).toMatchObject({ label: "이미 안내", kind: "skipped" });
});

test("학생 한 명에게 보내기는 유형이 있으면 유형별 경로를 쓴다", async () => {
  const paths: string[] = [];
  const requester = { request: async <T>(path: string) => { paths.push(path); return response([]) as ApiResponse<T>; } };
  await getReportRecipients(requester, { enrollmentId: "11", semesterId: "1", studentId: "7", phase: "BEGINNING" });
  await getReportRecipients(requester, { enrollmentId: "11", semesterId: "1", studentId: "7" });
  expect(paths).toEqual(["/v1/portal-reports/enrollments/11/semesters/1/phases/BEGINNING/link-messages/recipients", "/v1/portal-reports/enrollments/11/semesters/1/link-messages/recipients"]);
});

test("410 FEEDBACK_SMS_RETIRED는 리포트 안내로 바뀌었다는 안내로 바꾼다", () => {
  expect(isFeedbackSmsRetired(new ApiError({ kind: "http", status: 410, message: "gone" }))).toBe(true);
  expect(isFeedbackSmsRetired(new ApiError({ kind: "validation", status: 422, message: "invalid" }))).toBe(false);
  expect(new FeedbackSmsRetiredError().message).toContain("리포트 안내");
});
