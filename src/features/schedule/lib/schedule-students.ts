import type { ScheduleBoardCell } from "../../../entities/models";

export function resolveScheduleStudents(cell: ScheduleBoardCell) {
  if (cell.roster?.length) return cell.roster;
  return cell.students
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const match = item.match(/^(.+?)\((\d+)\)$/);
      return match ? { name: match[1], grade: match[2] } : { name: item, grade: "-" };
    })
    .filter((student) => !["수업 없음", "개별 확인", "배정 확인", "-", "—"].includes(student.name));
}

export function formatScheduleStudents(cell: ScheduleBoardCell) {
  const roster = resolveScheduleStudents(cell);
  if (!roster.length) return cell.students;
  return roster.map((student) => `${student.name}(${student.grade})`).join(", ");
}
