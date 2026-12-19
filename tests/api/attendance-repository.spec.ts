import { expect, test } from "@playwright/test";
import {
  changeAttendance,
  changeAttendanceBatch,
  getTodayAttendance,
  lookupKioskGuardians,
  resolveKioskGuardian,
  recordKioskVisit,
  type AttendanceRequester,
} from "../../src/entities/attendance/api/attendance-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";

const item = (enrollmentId: number, sessionId: number, status = "NOT_ARRIVED") => ({
  version: status === "NOT_ARRIVED" ? 0 : 1,
  inputSource: status === "NOT_ARRIVED" ? null : "OPERATOR",
  attendanceId: status === "NOT_ARRIVED" ? null : enrollmentId + 100,
  enrollmentId,
  sessionId,
  studentId: enrollmentId + 200,
  studentName: `학생 ${enrollmentId}`,
  grade: "초5",
  courseId: 46001,
  courseName: "Python C1",
  instructorId: 2,
  instructorName: "Young",
  scheduledAt: "10:00:00",
  checkedAt: status === "NOT_ARRIVED" ? null : "2026-08-22T01:01:00Z",
  status,
  guardianRelationship: "MOTHER",
  guardianName: "보호자",
  guardianPhone: "010-****-5678",
  smsStatus: status === "NOT_ARRIVED" ? "NOT_SENT" : "FAILED",
});

test("키오스크는 뒤 4자리로 보호자를 고른 뒤 출석 후보 token을 사용한다", async () => {
  const calls: Array<{ path: string; options: unknown }> = [];
  const requester: AttendanceRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { calls.push({ path, options }); if (path.endsWith("/lookup?includeCheckout=true")) return response({ guardians: [{ guardianSelectionToken: "22222222-2222-4222-8222-222222222222", guardianName: "김보호" }, { guardianSelectionToken: "33333333-3333-4333-8333-333333333333", guardianName: null, relationship: "FATHER" }] } as T); if (path.includes("/guardians/")) return response([{ candidateToken: "11111111-1111-4111-8111-111111111111", studentName: "샘플학생01", studentKey: "66666666-6666-4666-8666-666666666666", action: "CHECK_IN", maskedStudentName: "샘*생01", grade: "초5", courseName: "Python C1", scheduledAt: "10:00:00" }] as T); return response({ id: 1, enrollmentId: 2, classSessionId: 3, status: "PRESENT", checkedAt: "2026-08-22T01:01:00Z", version: 1, inputSource: "OPERATOR", modifiedByName: "Young" } as T); } };
  const guardians = await lookupKioskGuardians(requester, "5678");
  const candidates = await resolveKioskGuardian(requester, guardians[0].guardianSelectionToken);
  await recordKioskVisit(requester, candidates[0]);
  expect(guardians[0]).toMatchObject({ guardianName: "김보호", relationship: null });
  expect(guardians[1]).toMatchObject({ guardianName: null, relationship: "FATHER" });
  expect(candidates[0]).toMatchObject({ maskedStudentName: "샘*생01", scheduledAt: "10:00" });
  expect(calls[0]).toEqual({ path: "/v1/attendance/kiosk/lookup?includeCheckout=true", options: { method: "POST", body: { phoneLastFour: "5678" } } });
  expect(calls[1].path).toContain(guardians[0].guardianSelectionToken);
  expect(calls[2].path).toContain(candidates[0].candidateToken);
});

const response = <T>(data: T): ApiResponse<T> => ({
  data,
  status: 200,
  requestId: "request-attendance",
  headers: new Headers(),
});

test("오늘 출결 repository는 모든 페이지와 미도착 변경 키를 보존한다", async () => {
  const paths: string[] = [];
  const requester: AttendanceRequester = {
    async request<T>(path: string): Promise<ApiResponse<T>> {
      paths.push(path);
      const page = Number(new URL(path, "http://local").searchParams.get("page"));
      return response({
        date: "2026-08-22",
        items: [item(46008 + page, 46009 + page)],
        summary: { totalCount: 2, checkedCount: 0, lateCount: 0, notArrivedCount: 2, absentCount: 0, smsAttentionCount: 0 },
        page,
        size: 100,
        totalElements: 2,
        totalPages: 2,
      } as T);
    },
  };

  const result = await getTodayAttendance(requester, { date: "2026-08-22" });

  expect(result.rows).toHaveLength(2);
  expect(result.rows[0]).toMatchObject({
    id: "not-arrived-46008-46009",
    enrollmentId: "46008",
    sessionId: "46009",
    studentId: "46208",
    status: "미도착",
    version: 0,
    inputSource: null,
  });
  expect(paths[0]).toContain("date=2026-08-22");
  expect(paths[0]).toContain("size=100");
  expect(paths[1]).toContain("page=1");
});

test("출결 변경은 enrollment/session ID 경로와 wire enum을 사용한다", async () => {
  let requestPath = "";
  let requestOptions: Parameters<AttendanceRequester["request"]>[1];
  const requester: AttendanceRequester = {
    async request<T>(path, options): Promise<ApiResponse<T>> {
      requestPath = path;
      requestOptions = options;
      return response({
        id: 46108,
        enrollmentId: 46008,
        classSessionId: 46009,
        status: "PRESENT",
        checkedAt: "2026-08-22T01:01:00Z",
        modifiedByAccountId: 2,
        inputSource: "OPERATOR", modifiedByName: "Young",
        version: 1,
      } as T);
    },
  };

  const result = await changeAttendance(requester, {
    enrollmentId: "46008",
    sessionId: "46009",
    expectedVersion: 0,
    status: "출석",
  });

  expect(requestPath).toBe("/v1/attendance/enrollments/46008/sessions/46009");
  expect(requestOptions).toMatchObject({ method: "PUT", body: { status: "PRESENT", expectedVersion: 0 } });
  expect(result).toMatchObject({ enrollmentId: "46008", sessionId: "46009", status: "PRESENT" });
});

test("출결 일괄 변경은 한 요청에 enrollment/session ID와 wire enum을 보낸다", async () => {
  let requestPath = "";
  let requestOptions: Parameters<AttendanceRequester["request"]>[1];
  const requester: AttendanceRequester = {
    async request<T>(path, options): Promise<ApiResponse<T>> {
      requestPath = path;
      requestOptions = options;
      return response({
        items: [46008, 46018].map((enrollmentId) => ({ id: enrollmentId + 100, enrollmentId, classSessionId: 46009, status: "ABSENT", checkedAt: null, modifiedByAccountId: 2, inputSource: "OPERATOR", modifiedByName: "Young", version: 1 })),
        changedCount: 2,
        unchangedCount: 0,
      } as T);
    },
  };

  const result = await changeAttendanceBatch(requester, {
    items: [{ enrollmentId: "46008", sessionId: "46009", expectedVersion: 0 }, { enrollmentId: "46018", sessionId: "46009", expectedVersion: 7 }],
    status: "결석",
  });

  expect(requestPath).toBe("/v1/attendance/batch");
  expect(requestOptions).toMatchObject({ method: "PUT", body: { status: "ABSENT", items: [{ enrollmentId: 46008, sessionId: 46009, expectedVersion: 0 }, { enrollmentId: 46018, sessionId: 46009, expectedVersion: 7 }] } });
  expect(result.changedCount).toBe(2);
  expect(result.items.map((item) => item.enrollmentId)).toEqual(["46008", "46018"]);
});

test("출결 비교 토큰은 0을 보존하고 누락·음수·null을 저장 요청 전에 거부한다", async () => {
  let calls = 0;
  const requester: AttendanceRequester = { async request<T>(): Promise<ApiResponse<T>> { calls += 1; return response({} as T); } };
  for (const expectedVersion of [undefined, null, -1]) {
    const target = { enrollmentId: "1", sessionId: "2", expectedVersion: expectedVersion as unknown as number };
    await expect(changeAttendance(requester, { ...target, status: "출석" })).rejects.toThrow();
    await expect(changeAttendanceBatch(requester, { items: [target], status: "출석" })).rejects.toThrow();
  }
  expect(calls).toBe(0);
});

test("오늘 조회와 변경 응답의 nullable 입력 출처는 과거 데이터에서 추측하지 않는다", async () => {
  for (const source of [undefined, null, "KIOSK", "INSTRUCTOR", "OPERATOR", "NEW_SOURCE"]) {
    const requester: AttendanceRequester = { async request<T>(path): Promise<ApiResponse<T>> {
      if (path.startsWith("/v1/attendance/today")) return response({ date: "2026-08-22", items: [{ ...item(46008, 46009, "PRESENT"), inputSource: source }], summary: { totalCount: 1, checkedCount: 1, lateCount: 0, notArrivedCount: 0, absentCount: 0, smsAttentionCount: 0 }, page: 0, size: 100, totalElements: 1, totalPages: 1 } as T);
      return response({ id: 46108, enrollmentId: 46008, classSessionId: 46009, status: "PRESENT", checkedAt: "2026-08-22T01:01:00Z", modifiedByName: "Young", version: 1, inputSource: source } as T);
    } };
    const expected = source === "NEW_SOURCE" ? "UNKNOWN" : source ?? null;
    expect((await getTodayAttendance(requester, { date: "2026-08-22" })).rows[0]).toMatchObject({ inputSource: expected, checkedAt: "10:01" });
    expect(await changeAttendance(requester, { enrollmentId: "46008", sessionId: "46009", expectedVersion: 0, status: "출석" })).toMatchObject({ inputSource: expected, checkedAt: "2026-08-22T01:01:00Z" });
  }
});

test("입력 출처의 하위 호환 처리와 별개로 조회·변경 응답의 version은 필수다", async () => {
  for (const version of [undefined, null, -1]) {
    const requester: AttendanceRequester = { async request<T>(path): Promise<ApiResponse<T>> {
      if (path.startsWith("/v1/attendance/today")) return response({ date: "2026-08-22", items: [{ ...item(46008, 46009), version }], summary: { totalCount: 1, checkedCount: 0, lateCount: 0, notArrivedCount: 1, absentCount: 0, smsAttentionCount: 0 }, page: 0, size: 100, totalElements: 1, totalPages: 1 } as T);
      return response({ id: 46108, enrollmentId: 46008, classSessionId: 46009, status: "PRESENT", checkedAt: null, modifiedByName: "Young", version } as T);
    } };
    await expect(getTodayAttendance(requester, { date: "2026-08-22" })).rejects.toMatchObject({ path: expect.stringMatching(/version$/) });
    await expect(changeAttendance(requester, { enrollmentId: "46008", sessionId: "46009", expectedVersion: 0, status: "출석" })).rejects.toMatchObject({ path: expect.stringMatching(/version$/) });
  }
});
