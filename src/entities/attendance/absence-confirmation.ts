import type { AttendanceRow } from "../models";
import { studentLabels, type RosterRow } from "../student/student-label";

function absenceNames(targets: AttendanceRow[], roster: RosterRow[]) {
  const label = studentLabels(roster);
  const names = targets.slice(0, 5).map(row => {
    const display = label(row);
    if (display.distinct) return display.text;
    const otherGrade = roster.some(other =>
      ("student" in other ? other.student : other.name) === row.student && row.grade !== other.grade);
    return otherGrade && row.grade ? `${row.student} · ${row.grade}` : row.student;
  });
  const more = targets.length > names.length ? ` 외 ${targets.length - names.length}명` : "";
  return names.join(", ") + more;
}

export function absenceConfirmation(targets: AttendanceRow[], date: string | null, roster: RosterRow[]) {
  const first = targets[0];
  const [, month, day] = date?.split("-") ?? [];
  const lesson = date ? `${first.course} · ${Number(month)}/${Number(day)} ${first.scheduledAt}\n` : "";
  const names = absenceNames(targets, roster);
  const list = targets.length > 1 ? `${names}\n` : "";
  return {
    title: `${targets.length === 1 ? names + " 학생을" : targets.length + "명을"} 결석으로 기록할까요?`,
    description: `${list}${lesson}보강 대상으로 등록됩니다.`,
    confirmLabel: "결석 기록",
    destructive: false,
  };
}
