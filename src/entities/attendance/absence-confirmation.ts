import type { AttendanceRow } from "../models";

export function absenceNames(targets: AttendanceRow[], roster: AttendanceRow[]) {
  const names = targets.slice(0, 5).map(row => {
    const duplicate = roster.some(other => other !== row && other.student === row.student);
    return duplicate && row.grade ? `${row.student}(${row.grade})` : row.student;
  });
  const more = targets.length > names.length ? ` 외 ${targets.length - names.length}명` : "";
  return names.join(", ") + more;
}

export function absenceConfirmation(targets: AttendanceRow[], date: string, roster: AttendanceRow[]) {
  const first = targets[0];
  const [, month, day] = date.split("-");
  const names = absenceNames(targets, roster);
  const list = targets.length > 1 ? `${names}\n` : "";
  return {
    title: `${targets.length === 1 ? names : targets.length + "명을"} 결석으로 기록할까요?`,
    description: `${list}${first.course} · ${Number(month)}/${Number(day)} ${first.scheduledAt}\n보강 대상으로 등록됩니다.`,
    confirmLabel: "결석 기록",
    destructive: false,
  };
}
