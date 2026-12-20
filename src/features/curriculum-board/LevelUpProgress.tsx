import type { CurriculumBoard, CurriculumNodeId } from "../../entities/curriculum/models";
import type { LevelUpProgress as Progress } from "../../entities/curriculum/level-up";
import styles from "./LevelUpCondition.module.css";
const result = (value: boolean | null) => value == null ? "확인 대기" : value ? "충족" : "미충족";
export function LevelUpProgress({ value, board, currentIds }: { currentIds: CurriculumNodeId[]; value: Progress; board: CurriculumBoard }) {
  const c = value.condition;
  const next = board.content.courses.find(course => course.id === c.nextNodeId);
  const alreadyEnrolled = next && currentIds.includes(next.id);
  return <section className={styles.progress} aria-label="레벨업 조건 충족 현황">
    <strong>{alreadyEnrolled ? `${next.title} · 레벨업 조건` : next ? `다음 과정 · ${next.title}` : "레벨업 조건"}</strong>
    <p>{c.description}</p>
    <ul>
      {c.minCompletedLessonCount != null && <li>완료 교안 {value.completedLessonCount ?? "확인 중"}/{c.minCompletedLessonCount}개 · {result(value.completedLessonMet)}</li>}
      {c.minDiagnosticScorePercent != null && <li>진단 최고 점수 {value.bestDiagnosticScorePercent == null ? "확정 점수 없음" : `${value.bestDiagnosticScorePercent}%`} · 기준 {c.minDiagnosticScorePercent}% 이상 · {result(value.diagnosticScoreMet)}</li>}
    </ul>
    {value.quantitativeMet != null && <small>정량 기준 {result(value.quantitativeMet)}{!alreadyEnrolled && " · 다음 과정 배치는 선생님이 확인합니다."}</small>}
  </section>;
}
