import type { ReactNode } from "react";
import type { StudentDetail } from "../../entities/student/api/student-directory-mapper";
import { guardianRealName } from "../../entities/guardian/guardian-display";
import styles from "./StudentProfileSummary.module.css";

export function StudentProfileSummary({ student, history, parentLink }: { student: StudentDetail; history?: ReactNode; parentLink?: ReactNode }) {
  const guardian = student.guardians.find(item => item.primary);
  return <aside className={styles.sidebar} aria-label="학생 프로필 요약">
    <section className={styles.panel}><h3>요약</h3><dl>
      <div><dt>현재 단계</dt><dd>{student.progresses.map(item => item.stage?.name ?? "진단 전").join(" · ") || "단계 미등록"}</dd></div>
      <div><dt>수강반</dt><dd>{student.enrollments.length ? student.enrollments.map(item => <p key={item.id}>{item.className}<small>{item.courseName} · {item.instructor?.name ?? "강사 미배정"}</small></p>) : "현재 수강 중인 반이 없습니다."}</dd></div>
      <div><dt>보호자</dt><dd>{guardian ? <>{[guardian.displayName, guardianRealName(guardian.name) && guardian.relationshipLabel].filter(Boolean).join(" · ")}<small>{guardian.phone || "연락처 미등록"}</small></> : "보호자 미연결"}</dd></div>
    </dl>{parentLink}</section>
    {history}
  </aside>;
}
