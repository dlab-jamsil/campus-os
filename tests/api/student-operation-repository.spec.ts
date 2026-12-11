import { expect, test } from "@playwright/test";
import type { AuthenticatedRequester } from "../../src/entities/schedule/api/schedule-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";
import { getOperationSummaries, getReturnAlerts } from "../../src/entities/student/api/student-operation-repository";

const scope = { campusId: 1, kind: "ASSIGNED", instructorId: 2 };
const item = { studentId: 4, instructorIds: [2], attendanceSummary: { from: "2026-11-08", to: "2026-12-05", denominator: 8, present: 4, late: 1, absent: 2, notArrived: 1 }, unwrittenFeedbackCount: 3, semesterProgress: { startDate: "2026-09-01", endDate: "2026-12-31", currentWeek: 14, totalWeeks: 18 } };
function client(respond: (path: string) => unknown): AuthenticatedRequester {
  return { async request<T>(path: string): Promise<ApiResponse<T>> { return { data: respond(path) as T, status: 200, headers: new Headers(), requestId: "test" }; } };
}
test("배치 ID는 반복 파라미터로 보내며 서버 수치와 범위를 그대로 읽는다", async () => {
  const value = await getOperationSummaries(client(path => {
    expect(path).toBe("/v1/students/operation-summaries?semesterId=101&studentIds=4&studentIds=5");
    return { scope, semesterId: 101, asOf: "2026-12-05", items: [item], nextCursor: null };
  }), "101", { studentIds: ["4", "5"] });
  expect(value.scope).toBe("ASSIGNED");
  expect(value.items).toEqual([{ ...item, semesterAttendance: null, studentId: "4", instructorIds: ["2"] }]);
});
test("단건 필터와 빈 학기는 유지하고 잘못된 수치는 0으로 대체하지 않는다", async () => {
  const empty = { scope, semesterId: 101, asOf: "2026-12-05", items: [] };
  expect((await getOperationSummaries(client(path => {
    expect(path).toBe("/v1/students/operation-summaries?semesterId=101&studentId=4");
    return empty;
  }), "101", { studentId: "4" })).items).toEqual([]);
  for (const invalid of [null, -1, "8"]) {
    await expect(getOperationSummaries(client(() => ({ ...empty, items: [{ ...item, attendanceSummary: { ...item.attendanceSummary, denominator: invalid } }] })), "101", { studentId: "4" })).rejects.toThrow();
  }
});
test("복귀 알림은 서버 날짜를 보존하고 잘못된 날짜는 거부한다", async () => {
  const alert = { studentId: 4, studentName: "샘플학생01", pauseId: 70, returnDate: "2026-12-12", alertStartDate: "2026-12-05" };
  const result = await getReturnAlerts(client(path => {
    expect(path).toBe("/v1/operations/return-alerts");
    return { scope, asOf: "2026-12-05", items: [alert] };
  }));
  expect(result.items).toEqual([{ ...alert, studentId: "4", pauseId: "70" }]);
  await expect(getReturnAlerts(client(() => ({ scope, asOf: "invalid", items: [] })))).rejects.toThrow();
});

test("복귀 알림 학생 이름은 필수 문자열이며 누락·null·숫자를 거부한다", async () => {
  for (const studentName of [undefined, null, 4]) {
    await expect(getReturnAlerts(client(() => ({ scope, asOf: "2026-12-05", items: [{ studentId: 4, studentName, pauseId: 70, returnDate: "2026-12-12", alertStartDate: "2026-12-05" }] })))).rejects.toThrow();
  }
});

test("학기 누적 출석은 최근 출석과 별도로 0도 보존한다", async () => {
  const semesterAttendance = { ...item.attendanceSummary, denominator: 12, present: 0, late: 2 };
  const result = await getOperationSummaries(client(() => ({ scope, semesterId: 101, asOf: "2026-12-05", items: [{ ...item, semesterAttendance }] })), "101", { studentId: "4" });
  expect(result.items[0].semesterAttendance).toEqual(semesterAttendance);
  expect(result.items[0].attendanceSummary.denominator).toBe(8);
});
