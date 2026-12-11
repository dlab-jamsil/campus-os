import { expect, test } from "@playwright/test";
import {
  completeMakeup,
  getMakeups,
  requestMakeupNotice,
  scheduleMakeup,
  skipMakeup,
} from "../../src/entities/attendance/api/makeup-repository";
import type { AttendanceRequester } from "../../src/entities/attendance/api/attendance-repository";
import type { MakeupRow } from "../../src/entities/models";
import type { ApiResponse } from "../../src/shared/api/api-client";

const dto = {
  id: 701,
  attendanceId: 801,
  enrollmentId: 51,
  studentId: 4,
  studentName: "샘플학생01",
  grade: "초5",
  courseName: "Python C1",
  absentDate: "2026-08-20",
  absenceReason: "학교 행사",
  assignedAccountId: null,
  assignedAccountName: null,
  replacementCourseId: null,
  replacementCourseName: null,
  scheduledAt: null,
  status: "REQUESTED",
  noticeStatus: "NOT_SENT",
  version: 0,
};

const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "makeup", headers: new Headers() });

test("보강 목록은 서버 상태와 summary를 화면 모델로 보존한다", async () => {
  const requester: AttendanceRequester = { request: async <T>() => response({ items: [dto], summary: { requestedCount: 1, scheduledCount: 0, completedCount: 0 }, page: 0, size: 100, totalElements: 1, totalPages: 1 } as T) };

  await expect(getMakeups(requester)).resolves.toEqual({
    rows: [expect.objectContaining({ id: "701", student: "샘플학생01", status: "일정 필요", notice: "안내 필요", version: 0 })],
    summary: { requestedCount: 1, scheduledCount: 0, completedCount: 0 },
  });
});

test("보강 일정·미진행·완료·안내 명령은 stable ID와 version을 사용한다", async () => {
  const calls: Array<{ path: string; body: unknown }> = [];
  const requester: AttendanceRequester = { request: async <T>(path, options) => { calls.push({ path, body: options?.body }); return response({ ...dto, status: path.endsWith("/complete") ? "COMPLETED" : path.endsWith("/skip") ? "SKIPPED" : "SCHEDULED", noticeStatus: path.endsWith("/notice") ? "REQUESTED" : "NOT_SENT", assignedAccountId: 2, assignedAccountName: "Young", replacementCourseId: 71, replacementCourseName: "Python C1", scheduledAt: "2026-08-27T06:00:00Z", version: 1 } as T); } };
  const row: MakeupRow = { id: "701", student: "샘플학생01", grade: "초5", course: "Python C1", courseId: "71", absentDate: "2026-08-20", reason: "학교 행사", teacher: "Young", assignedAccountId: "2", scheduledDate: "2026-08-27", scheduledTime: "15:00", status: "예정", notice: "안내 필요", version: 0 };

  await scheduleMakeup(requester, row);
  await skipMakeup(requester, row);
  await completeMakeup(requester, row);
  await requestMakeupNotice(requester, row);

  expect(calls).toEqual([
    { path: "/v1/attendance/makeups/701/schedule", body: { assignedAccountId: 2, courseId: 71, scheduledDate: "2026-08-27", scheduledTime: "15:00", version: 0 } },
    { path: "/v1/attendance/makeups/701/skip", body: { reason: "보강을 진행하지 않음", version: 0 } },
    { path: "/v1/attendance/makeups/701/complete", body: { version: 0 } },
    { path: "/v1/attendance/makeups/701/notice", body: { version: 0 } },
  ]);
});
