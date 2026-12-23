import type { AttendanceRow } from "../models";
import { studentLabels } from "../student/student-label";

export function attendanceLabels(rows: AttendanceRow[]) {
  return studentLabels(rows, row => ({
    id: row.studentId, name: row.student, grade: row.grade, context: row.course + " " + row.scheduledAt,
  }));
}

function absenceNames(targets: AttendanceRow[], roster: AttendanceRow[]) {
  const label = attendanceLabels(roster);
  const names = targets.slice(0, 5).map(row => {
    const display = label(row);
    if (display !== row.student) return row.grade ? `${display} · ${row.grade}` : display;
    const duplicate = roster.some(other => other.student === row.student &&
      (row.studentId && other.studentId ? row.studentId !== other.studentId : row.grade !== other.grade));
    return duplicate && row.grade ? `${row.student}(${row.grade})` : row.student;
  });
  const more = targets.length > names.length ? ` 외 ${targets.length - names.length}명` : "";
  return names.join(", ") + more;
}

export function absenceConfirmation(targets: AttendanceRow[], date: string | null, roster: AttendanceRow[]) {
  const first = targets[0];
  const [, month, day] = date?.split("-") ?? [];
  const lesson = date ? `${first.course} · ${Number(month)}/${Number(day)} ${first.scheduledAt}\n` : "";
  const label = attendanceLabels(roster);
  const names = absenceNames(targets, roster);
  const list = targets.length > 1 ? `${names}\n` : "";
  return {
    title: `${targets.length === 1 ? names + " 학생을" : targets.length + "명을"} 결석으로 기록할까요?`,
    description: `${list}${lesson}보강 대상으로 등록됩니다.`,
    confirmLabel: "결석 기록",
    destructive: false,
  };
}
