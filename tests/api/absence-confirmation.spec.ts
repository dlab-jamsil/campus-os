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
  expect(options.description).toBe("동명(초1), 동명(초2), 학생2, 학생3, 학생4 외 2명\n수학 · 8/2 09:30\n보강 대상으로 등록됩니다.");
});
