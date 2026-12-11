import type { StudentDirectoryItem } from "../../entities/student/api/student-directory-mapper";
import type { AssessmentSummary } from "../../entities/curriculum/placement-summary";
import styles from "./UnplacedStudentsPanel.module.css";

type Props = {
  students: StudentDirectoryItem[];
  assessments: Record<string, AssessmentSummary | null | undefined>;
  assessmentFailed: string[];
  isLoading: boolean;
  disabled: boolean;
  onPlace: (studentId: string) => void;
};

/** 현재 목록 페이지에서 커리큘럼 위치가 없는 학생입니다. 전체 미배치 집계 API는 아직 없습니다. */
export function UnplacedStudentsPanel({ students, assessments, assessmentFailed, isLoading, disabled, onPlace }: Props) {
  return <aside className={styles.panel} aria-labelledby="unplaced-students-heading">
    <header>
      <h3 id="unplaced-students-heading">커리큘럼 미배치 {students.length}명</h3>
      <p>이 페이지 학생 기준입니다. 진단 결과를 보고 과정과 단계를 정해 주세요.</p>
    </header>
    {isLoading && !students.length && <p className={styles.empty} role="status">학생 위치를 확인하는 중입니다.</p>}
    {!isLoading && !students.length && <p className={styles.empty}>이 페이지에는 미배치 학생이 없습니다.</p>}
    {students.length > 0 && <ul>{students.map(student => {
      const assessment = assessments[student.id];
      const note = assessmentFailed.includes(student.id) ? "진단 기록 확인 불가" : assessment ? `${assessment.title} · ${assessment.label}` : assessment === null ? "진단 전" : "진단 기록 확인 중";
      return <li key={student.id}>
        <div><strong>{student.name}</strong>{student.grade && <span>{student.grade}</span>}</div>
        <p>{note}</p>
        <button className="ghost-button" type="button" disabled={disabled} aria-label={`${student.name} 배치`} onClick={() => onPlace(student.id)}>배치</button>
      </li>;
    })}</ul>}
  </aside>;
}
