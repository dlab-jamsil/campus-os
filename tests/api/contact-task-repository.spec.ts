import { expect, test } from "@playwright/test";
import { getTodayAttendance, type AttendanceRequester } from "../../src/entities/attendance/api/attendance-repository";
import { classifyContactTaskFailure, completeContactTask, getContactTaskHistory } from "../../src/entities/contact-task/api/contact-task-repository";
import { ApiError } from "../../src/shared/api/api-error";
import type { ApiResponse } from "../../src/shared/api/api-client";

const response = <T,>(data: T): ApiResponse<T> => ({ data, status: 200, headers: new Headers() } as ApiResponse<T>);
const task = { id: "ATTENDANCE_LATE-46009-46008", reason: "ATTENDANCE_LATE", status: "COMPLETED", completedAt: "2026-08-22T01:05:00Z", completedBy: { accountId: 1, name: "캠퍼스 관리자" }, version: 2 };
const today = (contactTask: unknown, omit = false) => ({
  date: "2026-08-22",
  items: [{
    version: 1, inputSource: "OPERATOR", attendanceId: 46108, enrollmentId: 46008, sessionId: 46009, studentId: 4, studentName: "학생", grade: "초5",
    courseId: 46001, courseName: "Python C1", instructorId: 2, instructorName: "Young", scheduledAt: "10:00:00", checkedAt: "2026-08-22T01:01:00Z",
    status: "LATE", guardianRelationship: "FATHER", guardianName: null, guardianPhone: "010-****-5678", smsStatus: "SENT",
    ...(omit ? {} : { contactTask }),
  }],
  summary: { totalCount: 1, checkedCount: 1, lateCount: 1, notArrivedCount: 0, absentCount: 0, smsAttentionCount: 0 },
  page: 0, size: 100, totalElements: 1, totalPages: 1,
});

test("오늘 출결의 contactTask는 계약대로 읽고, 없는 응답은 null로 받는다", async () => {
  for (const [body, expected] of [[today(task), { ...task, completedBy: { accountId: "1", name: "캠퍼스 관리자" } }], [today(null), null], [today(undefined, true), null]] as const) {
    const requester: AttendanceRequester = { async request<T>() { return response(body as T); } };
    const [row] = (await getTodayAttendance(requester, { date: "2026-08-22" })).rows;
    expect(row.contactTask).toEqual(expected);
    expect(row.guardianRole).toBe("아버지");
  }
  const invalid: AttendanceRequester = { async request<T>() { return response(today({ ...task, status: "DONE" }) as T); } };
  await expect(getTodayAttendance(invalid, { date: "2026-08-22" })).rejects.toMatchObject({ path: expect.stringMatching(/contactTask\.status$/) });
});

test("연락 완료는 version·idempotencyKey·공백 제거한 메모를 PUT으로 보내고 응답을 그대로 돌려준다", async () => {
  const calls: Array<{ path: string; options: unknown }> = [];
  const requester = { async request<T>(path: string, options?: unknown) { calls.push({ path, options }); return response({ ...task, note: "통화함" } as T); } };
  const saved = await completeContactTask(requester, { taskId: "ATTENDANCE_LATE-46009-46008", expectedVersion: 1, idempotencyKey: "key-1", note: "  " });
  expect(saved).toMatchObject({ status: "COMPLETED", version: 2, completedBy: { name: "캠퍼스 관리자" } });
  expect(calls).toEqual([{ path: "/v1/contact-tasks/ATTENDANCE_LATE-46009-46008/completion", options: { method: "PUT", body: { expectedVersion: 1, note: null, idempotencyKey: "key-1" } } }]);
});

test("연락 완료 오류 코드는 충돌·대상 아님·없음·거부·결과 미확인으로 나눈다", () => {
  const error = (status: number, code?: string) => new ApiError({ kind: status >= 500 ? "server" : "http", message: "x", status, details: code ? { code } : undefined });
  expect(classifyContactTaskFailure(error(409, "CONTACT_TASK_VERSION_CONFLICT"))).toBe("conflict");
  expect(classifyContactTaskFailure(error(404, "CONTACT_TASK_NOT_TARGET"))).toBe("not-target");
  expect(classifyContactTaskFailure(error(404, "CONTACT_TASK_NOT_FOUND"))).toBe("not-found");
  expect(classifyContactTaskFailure(error(409, "CONTACT_TASK_IDEMPOTENCY_CONFLICT"))).toBe("rejected");
  expect(classifyContactTaskFailure(error(400, "VALIDATION_ERROR"))).toBe("rejected");
  expect(classifyContactTaskFailure(error(503))).toBe("unknown");
  expect(classifyContactTaskFailure(new TypeError("network"))).toBe("unknown");
});

test("연락 이력은 GET history로 최신순 항목을 그대로 읽고 빈 이력과 잘못된 항목을 구분한다", async () => {
  const paths: string[] = [];
  const history = { id: "ATTENDANCE_LATE-46009-46008", reason: "ATTENDANCE_LATE", status: "COMPLETED", version: 2, items: [
    { version: 2, completedAt: "2026-08-22T01:20:00Z", completedBy: { accountId: 1, name: "캠퍼스 관리자" }, note: "도착 확인" },
    { version: 1, completedAt: "2026-08-22T01:05:00Z", completedBy: null, note: null },
  ] };
  const requester = (body: unknown) => ({ async request<T>(path: string) { paths.push(path); return response(body as T); } });
  const read = await getContactTaskHistory(requester(history), "ATTENDANCE_LATE-46009-46008");
  expect(paths).toEqual(["/v1/contact-tasks/ATTENDANCE_LATE-46009-46008/history"]);
  expect(read.items.map(item => [item.version, item.note, item.completedBy?.accountId ?? null])).toEqual([[2, "도착 확인", "1"], [1, null, null]]);
  const empty = await getContactTaskHistory(requester({ ...history, status: "PENDING", version: 0, items: [] }), "x");
  expect(empty).toMatchObject({ status: "PENDING", version: 0, items: [] });
  await expect(getContactTaskHistory(requester({ ...history, items: [{ version: 1, completedAt: null, completedBy: null, note: null }] }), "x")).rejects.toMatchObject({ path: expect.stringMatching(/items\[0\]\.completedAt$/) });
});
