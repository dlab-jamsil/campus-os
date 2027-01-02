import { TriangleAlert } from "lucide-react";
import type { ActiveEnrollmentSummary, EnrollmentCandidate } from "../../entities/schedule/api/student-assignment-repository";
import styles from "./EnrollmentConflict.module.css";

export function enrollmentConflict(student: EnrollmentCandidate, targetId: string) {
  const matches = student.activeEnrollments.filter(item => item.timeConflict);
  if (!student.timeConflict && !matches.length) return null;
  const certain = student.timeConflict && matches.length === 1 && matches[0].classId !== targetId
    && student.activeEnrollments.every(item => item.timeConflict !== undefined);
  return { source: certain ? matches[0] : undefined, names: matches.map(item => item.className).join(", ") };
}

export function EnrollmentConflict({ student, targetId, today }: {
  student: EnrollmentCandidate; targetId: string; today?: boolean;
}) {
  const conflict = enrollmentConflict(student, targetId);
  if (!conflict) return null;
  return <strong className={styles.warning}><TriangleAlert aria-hidden="true" size={15} />
    {conflict.names ? conflict.names + " 수업과 시간 겹침" : "정규 수업 시간 겹침"}
    {today ? " · 오늘만 추가" : !conflict.source ? " · 이동할 반을 확인할 수 없습니다." : ""}
  </strong>;
}

export function transferPrompt(student: EnrollmentCandidate, source: ActiveEnrollmentSummary, target: string) {
  return {
    title: "정규 수강 반을 이동할까요?",
    description: `${student.name} 학생의 수업 시간이 겹칩니다. 오늘부터 ‘${source.className}’ 수강을 종료하고 ‘${target}’ 반으로 옮깁니다. 이후 수업 명단에도 적용됩니다.`,
    confirmLabel: "정규 수강 이동",
  };
}
