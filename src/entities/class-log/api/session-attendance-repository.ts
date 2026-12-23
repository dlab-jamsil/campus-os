import { getTodayAttendance, changeAttendanceBatch } from "../../attendance/api/attendance-repository";
import { getClassRoster } from "../../schedule/api/student-assignment-repository";
import type { AuthenticatedRequester } from "../../schedule/api/schedule-repository";
import type { AttendanceSelection, AttendanceSaveResult, SessionAttendance, SessionContext } from "../models";
import { asArray, asEnum, asId, asIsoDate, asNullableString, asRecord } from "../../../shared/api/wire-contract";

/** Labels exclusions only. Eligibility always comes from the server's dated attendance roster. */
const exclusionReason = async (requester: AuthenticatedRequester, studentId: string, context: SessionContext) => {
  const response = asRecord((await requester.request(`/v1/students/${encodeURIComponent(studentId)}/lifecycle`)).data);
  for (const value of asArray(response.periods, "response.periods")) {
    const period = asRecord(value, "period");
    const kind = asEnum(period.kind, ["PAUSE", "WITHDRAWAL"] as const, "period.kind");
    const state = asEnum(period.state, ["SCHEDULED", "ACTIVE", "COMPLETED", "CANCELLED", "BLOCKED"] as const, "period.state");
    const start = asIsoDate(period.startDate, "period.startDate");
    const end = period.endDate === null ? null : asIsoDate(period.endDate, "period.endDate");
    const applies = asArray(period.enrollments, "period.enrollments").some(value => String(asId(asRecord(value).classId, "enrollment.classId")) === context.classId);
    if (!applies || state === "CANCELLED" || start > context.date || (end !== null && end <= context.date)) continue;
    if (kind === "WITHDRAWAL") return "퇴원 적용 기간 · 출결 대상 아님";
    const returnDate = asNullableString(period.returnDate, "period.returnDate");
    return returnDate ? `휴원 중 · ${returnDate} 복귀 예정` : "휴원 중 · 복귀일 미정";
  }
  return "이 회차 출결 대상 아님";
};

export async function getSessionAttendance(requester: AuthenticatedRequester, context: SessionContext, includeExclusions: boolean): Promise<SessionAttendance> {
  const attendance = await getTodayAttendance(requester, { date: context.date });
  const dayRoster = attendance.rows.map(({ studentId, student, grade }) => ({ studentId, student, grade }));
  const rows = attendance.rows.filter(row => row.sessionId === context.id);
  if (!includeExclusions) return { dayRoster, rows, excluded: [], exclusionError: false };
  try {
    const roster = await getClassRoster(requester, context.classId);
    let exclusionError = false;
    const excluded = await Promise.all(roster.items.filter(item => !rows.some(row => row.studentId === item.studentId)).map(async item => {
      let reason = "이 회차 출결 대상 아님";
      try { reason = await exclusionReason(requester, item.studentId, context); }
      catch { exclusionError = true; }
      return { studentId: item.studentId, name: item.studentName, grade: item.grade, reason };
    }));
    return { dayRoster, rows, excluded, exclusionError };
  } catch { return { dayRoster, rows, excluded: [], exclusionError: true }; }
}

export async function saveSessionAttendance(requester: AuthenticatedRequester, context: SessionContext, selections: AttendanceSelection[], includeExclusions: boolean): Promise<AttendanceSaveResult> {
  const latest = await getSessionAttendance(requester, context, includeExclusions);
  // A kiosk check-in may arrive while the teacher edits. Never replace it with a stale draft.
  const changedElsewhere = selections.some(selection => !latest.rows.some(row => row.enrollmentId === selection.enrollmentId && row.status === "미도착"));
  if (changedElsewhere) return { attendance: latest, savedCount: 0, changedElsewhere: true };
  let savedCount = 0;
  // The existing batch contract has one status per command. Each group commits separately.
  for (const status of ["출석", "지각", "결석"] as const) {
    const group = selections.filter(item => item.status === status);
    if (group.length === 0) continue;
    const result = await changeAttendanceBatch(requester, { status, items: group.map(item => ({ enrollmentId: item.enrollmentId, sessionId: context.id, expectedVersion: latest.rows.find(row => row.enrollmentId === item.enrollmentId)!.version })) });
    savedCount += result.changedCount;
  }
  return { attendance: await getSessionAttendance(requester, context, includeExclusions), savedCount, changedElsewhere: false };
}
