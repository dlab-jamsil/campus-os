import { expect, test } from "@playwright/test";
import { ApiError } from "../../src/shared/api/api-error";
import type { ApiResponse } from "../../src/shared/api/api-client";
import type { AttendanceRequester } from "../../src/entities/attendance/api/attendance-repository";
import { cancelPlannedAbsence, createPlannedAbsence, getPlannedAbsences, parseAttendancePlannedAbsence, plannedAbsenceFailureMessage } from "../../src/entities/attendance/api/planned-absence-repository";
import { canPlanAbsence } from "../../src/entities/attendance/planned-absence";

const view = { id: 9001, enrollmentId: 31, sessionId: 77, studentId: 12, studentName: "샘플학생01", reason: "보호자 사전 연락", status: "ACTIVE", source: "SCREEN", createdByName: "데스크", createdAt: "2026-12-24T01:00:00Z", cancelledAt: null, closedAt: null, version: 0, session: { date: "2026-12-25", startsAt: "17:00:00", endsAt: "19:00:00", courseId: 5, courseName: "파이썬 기초" } };
const requester = (status: number, data: unknown, calls: Array<{ path: string; options: unknown }>): AttendanceRequester => ({
  async request<T>(path: string, options?: unknown): Promise<ApiResponse<T>> { calls.push({ path, options }); return { data: data as T, status, requestId: "r", headers: new Headers() }; },
});
const apiError = (status: number, code?: string) => new ApiError({ kind: status >= 500 ? "server" : "http", message: "x", status, details: code ? { code } : undefined });

test("등록은 비운 사유를 보내지 않고 200은 기존 결석 예정으로 구별한다", async () => {
  const calls: Array<{ path: string; options: unknown }> = [];
  const created = await createPlannedAbsence(requester(201, view, calls), { enrollmentId: "31", sessionId: "77", reason: "  " });
  expect(calls[0]).toEqual({ path: "/v1/attendance/planned-absences", options: { method: "POST", body: { enrollmentId: 31, sessionId: 77 } } });
  expect(created).toMatchObject({ existing: false, plannedAbsence: { id: "9001", reason: "보호자 사전 연락", status: "ACTIVE", session: { date: "2026-12-25", startsAt: "17:00", courseName: "파이썬 기초" } } });
  const existing = await createPlannedAbsence(requester(200, view, calls), { enrollmentId: "31", sessionId: "77", reason: " 가족 여행 " });
  expect(calls[1].options).toEqual({ method: "POST", body: { enrollmentId: 31, sessionId: 77, reason: "가족 여행" } });
  expect(existing.existing).toBe(true);
});

test("취소는 조회한 version을 보내고 조회는 기간·학생·상태를 쿼리로 보낸다", async () => {
  const calls: Array<{ path: string; options: unknown }> = [];
  const cancelled = await cancelPlannedAbsence(requester(200, { ...view, status: "CANCELLED", version: 1 }, calls), { id: "9001", version: 0 });
  expect(calls[0]).toEqual({ path: "/v1/attendance/planned-absences/9001", options: { method: "DELETE", body: { version: 0 } } });
  expect(cancelled.status).toBe("CANCELLED");
  const list = await getPlannedAbsences(requester(200, [view], calls), { from: "2026-12-24", to: "2027-03-26", studentId: "12", status: "ACTIVE" });
  expect(calls[1].path).toBe("/v1/attendance/planned-absences?from=2026-12-24&to=2027-03-26&studentId=12&status=ACTIVE");
  expect(list).toHaveLength(1);
});

test("오늘 출결 항목의 결석 예정은 없거나 null이면 null이다", () => {
  expect(parseAttendancePlannedAbsence(undefined, "item")).toBeNull();
  expect(parseAttendancePlannedAbsence(null, "item")).toBeNull();
  expect(parseAttendancePlannedAbsence({ id: 5, reason: "감기", createdByName: "데스크", version: 2 }, "item")).toEqual({ id: "5", reason: "감기", createdByName: "데스크", version: 2 });
});

test("오류 코드마다 다음 행동을 안내한다", () => {
  expect(plannedAbsenceFailureMessage(apiError(409, "PLANNED_ABSENCE_SESSION_PAST"), "register")).toContain("지난 수업");
  expect(plannedAbsenceFailureMessage(apiError(409, "PLANNED_ABSENCE_SESSION_CANCELLED"), "register")).toContain("휴강");
  expect(plannedAbsenceFailureMessage(apiError(409, "PLANNED_ABSENCE_ATTENDANCE_RECORDED"), "register")).toContain("이미 출결이 기록된");
  expect(plannedAbsenceFailureMessage(apiError(409, "PLANNED_ABSENCE_VERSION_CONFLICT"), "cancel")).toContain("다른 곳에서");
  expect(plannedAbsenceFailureMessage(apiError(409, "PLANNED_ABSENCE_NOT_ACTIVE"), "cancel")).toContain("이미 취소됐거나");
  expect(plannedAbsenceFailureMessage(apiError(403), "cancel")).toBe("이 결석 예정을 취소할 권한이 없어요.");
  expect(plannedAbsenceFailureMessage(apiError(404), "register")).toContain("찾을 수 없어요");
  expect(plannedAbsenceFailureMessage(apiError(500), "register")).toContain("입력한 사유는 그대로 두었어요");
});

test("오늘 이후 미도착 회차에만 등록할 수 있다", () => {
  expect(canPlanAbsence("2026-12-24", "2026-12-24", "미도착")).toBe(true);
  expect(canPlanAbsence("2026-12-31", "2026-12-24", "미도착")).toBe(true);
  expect(canPlanAbsence("2026-12-23", "2026-12-24", "미도착")).toBe(false);
  expect(canPlanAbsence("2026-12-31", "2026-12-24", "출석")).toBe(false);
});
