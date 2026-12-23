import { expect, test } from "@playwright/test";
import { absenceConfirmation } from "../../src/entities/attendance/absence-confirmation";
import type { AttendanceRow } from "../../src/entities/models";

test("강사 결석 확인은 동명이인의 학년과 다섯 명 이후 남은 인원을 표시한다", () => {
  const rows: AttendanceRow[] = Array.from({ length: 7 }, (_, index) => ({
    id: String(index), student: index < 2 ? "동명" : `학생${index}`, grade: `초${index % 6 + 1}`,
    course: "수학", scheduledAt: "09:30", status: "미도착", teacher: "", guardian: "",
    checkedAt: "-", inputSource: null, smsStatus: "발송 안 함", version: 0,
  }));
  const options = absenceConfirmation(rows, "2026-08-02", rows);
  expect(options.title).toBe("7명을 결석으로 기록할까요?");
  expect(options.description).toBe("동명 · 초1, 동명 · 초2, 학생2, 학생3, 학생4 외 2명\n수학 · 8/2 09:30\n보강 대상으로 등록됩니다.");
});

test("하루 두 회차에 등록한 학생과 동명이인을 학생 ID로 구분한다", () => {
  const row: AttendanceRow = {
    id: "1", studentId: "7", student: "동명", grade: "초3", course: "수학", scheduledAt: "09:30",
    status: "미도착", teacher: "", guardian: "", checkedAt: "-", inputSource: null, smsStatus: "발송 안 함", version: 0,
  };
  const next = { ...row, id: "2", course: "영어", scheduledAt: "11:00" };
  const title = (other: AttendanceRow) => absenceConfirmation([row], "2026-08-02", [row, other]).title;
  expect(title(next)).toBe("동명 학생을 결석으로 기록할까요?");
  expect(title({ ...next, studentId: undefined })).toBe("동명 학생을 결석으로 기록할까요?");
  expect(title({ ...next, studentId: "8" })).toBe("동명 · 초3 · 학생\u00a0#7 학생을 결석으로 기록할까요?");
  const targets = [row, next];
  expect(absenceConfirmation(targets, null, targets).description).toBe("동명, 동명\n보강 대상으로 등록됩니다.");
});

test("같은 반의 동명이인은 다른 수강 건이 있어도 명단 순서와 무관하게 같은 학생 번호를 쓴다", () => {
  const row: AttendanceRow = {
    id: "1", studentId: "701", student: "동명", grade: "초3", course: "수학", scheduledAt: "09:30",
    status: "미도착", teacher: "", guardian: "", checkedAt: "-", inputSource: null, smsStatus: "발송 안 함", version: 0,
  };
  const other = { ...row, id: "2", studentId: "702" };
  const roster = [row, { ...row, id: "3", scheduledAt: "11:00" }, other];
  for (const rows of [roster, [...roster].reverse()]) {
    expect(absenceConfirmation([other], null, rows).title).toBe("동명 · 초3 · 학생\u00a0#702 학생을 결석으로 기록할까요?");
  }
});
