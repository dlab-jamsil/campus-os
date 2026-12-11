import type { Student } from "../../../entities/models";

export function formatCertifications(student: Student) {
  return student.certifications.length
    ? student.certifications.map((item) => `${item.name} ${item.status}`).join(", ")
    : student.certificate;
}

export function gradeToNumber(grade: string) {
  const match = grade.match(/(초|중|고)(\d?)/);
  if (!match) return grade;
  const value = Number(match[2] || 1);
  if (match[1] === "초") return String(value);
  if (match[1] === "중") return String(value + 6);
  return String(value + 9);
}

export function summarizeStudentNames(students: Student[], limit = 4) {
  const names = students.slice(0, limit).map((student) => student.name).join(", ");
  const rest = students.length - limit;
  return rest > 0 ? `${names} 외 ${rest}명` : names;
}
