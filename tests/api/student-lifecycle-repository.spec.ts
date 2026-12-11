import { expect, test } from "@playwright/test";
import { changeStudentLifecycle, getSeatHolds, parseStudentLifecycle } from "../../src/entities/student/api/student-lifecycle-repository";
import type { StudentRequester } from "../../src/entities/student/api/student-directory-repository";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";

const enrollment = { enrollmentId: 51, version: 3, classId: 61, className: "토요 파이썬", status: "PAUSED", effectiveFrom: "2026-08-24", effectiveTo: null, sourceEnrollmentId: null };
const period = { id: 70, kind: "PAUSE", startDate: "2026-12-05", returnDate: null, endDate: null, holdSeat: true, reason: null, state: "BLOCKED", failureCode: "CLASS_CANCELLED", version: 2, enrollments: [enrollment] };
const snapshot = { studentId: 4, status: "PAUSED", version: 4, enrollments: [enrollment], periods: [period], history: [{ id: 71, periodId: 70, action: "RETURN_BLOCKED", effectiveDate: "2026-12-12", actorAccountId: null, failureCode: "CLASS_CANCELLED", occurredAt: "2026-12-12T00:00:00Z" }] };

test("휴원 계약은 실제 날짜, nullable 복귀일과 자동 복귀 실패를 유지한다", () => {
  expect(parseStudentLifecycle(snapshot)).toMatchObject({ studentId: "4", version: 4, periods: [{ id: "70", returnDate: null, endDate: null, failureCode: "CLASS_CANCELLED", enrollments: [{ id: "51", classId: "61" }] }], history: [{ actorAccountId: null }] });
  expect(parseStudentLifecycle({ ...snapshot, periods: [], history: [], enrollments: [] }).periods).toEqual([]);
  for (const invalid of [{ ...snapshot, version: -1 }, { ...snapshot, periods: [{ ...period, startDate: "2026-02-30" }] }, { ...snapshot, status: "UNKNOWN" }, { ...snapshot, periods: [{ ...period, returnDate: undefined }] }]) expect(() => parseStudentLifecycle(invalid)).toThrow();
});

test("복귀와 이동 요청은 stable ID, version과 같은 멱등키를 전송한다", async () => {
  const calls: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: StudentRequester = { async request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> { calls.push({ path, options }); return { data: snapshot as T, status: 200, headers: new Headers(), requestId: "lifecycle-test" }; } };
  const input = { action: "returns" as const, studentId: "4", periodId: "70", version: 2, returnDate: "2026-12-12", transfers: [{ enrollmentId: "51", targetClassId: "62" }], idempotencyKey: "same-request" };
  await changeStudentLifecycle(requester, input); await changeStudentLifecycle(requester, input);
  expect(calls[0]).toEqual(calls[1]);
  expect(calls[0]).toMatchObject({ path: "/v1/students/4/returns", options: { method: "POST", body: { periodId: 70, version: 2, transfers: [{ enrollmentId: 51, targetClassId: 62 }], idempotencyKey: "same-request" } } });
});

test("자리 유지 조회는 포함 날짜 구간을 보내고 정원으로 변환하지 않는다", async () => {
  const requester: StudentRequester = { async request<T>(path: string): Promise<ApiResponse<T>> { expect(path).toBe("/v1/academic/classes/61/seat-holds?from=2026-12-05&to=2026-12-05"); return { data: [{ code: "SEAT_HELD", periodId: 70, studentId: 4, enrollmentId: 51, startDate: "2026-12-05", returnDate: null, endDate: null }] as T, status: 200, headers: new Headers(), requestId: "seat" }; } };
  await expect(getSeatHolds(requester, "61", "2026-12-05", "2026-12-05")).resolves.toMatchObject([{ code: "SEAT_HELD", studentId: "4", returnDate: null }]);
});

test("휴원 피드백의 대상 제외와 기존 작성 이력은 독립적으로 보존한다", async () => {
  const { parseFeedbackTargetDto } = await import("../../src/entities/feedback/api/feedback-dto");
  const { mapFeedbackTarget } = await import("../../src/entities/feedback/api/feedback-mapper");
  const base = { enrollmentId: 51, enrollmentStatus: "PAUSED", student: { id: 4, name: "샘플학생01" }, semester: { id: 101, name: "가을학기", startDate: "2026-08-01", endDate: null, status: "CURRENT" }, course: { id: 71, name: "Python C1" }, instructor: null };
  const phase = { phase: "MIDDLE", status: "SKIPPED", feedbackId: null, version: null, dueDate: null, eligible: false };
  const result = mapFeedbackTarget(parseFeedbackTargetDto({ ...base, phases: [phase, { ...phase, phase: "BEGINNING", status: "DRAFT", feedbackId: 7, version: 2, dueDate: "2026-12-16" }] }, "response"));
  expect(result.phases).toMatchObject([{ status: "skipped", statusLabel: "대상 제외", eligible: false, dueDate: null }, { status: "draft", feedbackId: "7", eligible: false, dueDate: "2026-12-16" }]);
  expect(() => parseFeedbackTargetDto({ ...base, phases: [{ ...phase, dueDate: "2026-02-30" }] }, "response")).toThrow();
});
