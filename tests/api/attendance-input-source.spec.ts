import { expect, test } from "@playwright/test";
import { attendanceInputSourceLabel, parseAttendanceInputSource } from "../../src/entities/attendance/input-source";

test("입력 출처가 없으면 null이고 모르는 값은 UNKNOWN이다", () => {
  for (const value of [undefined, null]) expect(parseAttendanceInputSource(value)).toBeNull();
  for (const value of ["NEW_SOURCE", "", 1, {}]) expect(parseAttendanceInputSource(value)).toBe("UNKNOWN");
  for (const value of ["KIOSK", "INSTRUCTOR", "OPERATOR"] as const) expect(parseAttendanceInputSource(value)).toBe(value);
  expect(attendanceInputSourceLabel("UNKNOWN")).toBe("입력 출처 미확인");
});
