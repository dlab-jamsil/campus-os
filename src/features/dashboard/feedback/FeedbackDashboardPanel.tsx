import type { PageId, Student } from "../../../entities/models";
import { InfoTile } from "../../../shared/ui/InfoTile";
import styles from "./FeedbackDashboardPanel.module.css";

export function FeedbackDashboardPanel({ onNavigate, students }: { onNavigate: (page: PageId) => void; students: Student[] }) {
  const completeCount = students.filter((student) => student.feedbackStatus === "전송 완료").length;
  const pendingCount = students.length - completeCount;
  const draftCount = students.filter((student) => student.feedbackStatus === "작성 중").length;
  const neededCount = students.filter((student) => student.feedbackStatus === "작성 필요").length;
  const rate = students.length ? Math.round((completeCount / students.length) * 100) : 0;

  return (
    <section className={`section-panel ${styles.panel}`}>
      <div className="section-heading">
        <h3>이번 학기 보호자 안내</h3>
        <button className="ghost-button" onClick={() => onNavigate("students")} type="button">학생 관리</button>
      </div>
      <div className={styles.body}>
        <div className={styles.rate}>
          <strong>{rate}%</strong>
          <span>전송 완료</span>
          <div aria-hidden="true"><i style={{ width: `${rate}%` }} /></div>
        </div>
        <div className={styles.countGrid}>
          <InfoTile label="전체 대상" value={`${students.length}명`} />
          <InfoTile label="전송 완료" value={`${completeCount}명`} />
          <InfoTile label="미완료" value={`${pendingCount}명`} />
          <InfoTile label="작성 중" value={`${draftCount}명`} />
          <InfoTile label="작성 필요" value={`${neededCount}명`} />
        </div>
      </div>
    </section>
  );
}
