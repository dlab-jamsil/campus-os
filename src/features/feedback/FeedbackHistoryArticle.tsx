import { Link } from "react-router-dom";
import type { FeedbackPhase, FeedbackTarget, TermFeedback } from "../../entities/feedback/api/feedback-mapper";
import styles from "./FeedbackHistoryArticle.module.css";

const sentDate = (value: string) => new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });

/**
 * 학기 피드백 이력 읽기. 학기 피드백 문자는 3단계 리포트로 통합되어(백엔드 #542) 작성·발송하지 않고
 * 저장된 본문, 작성 강사와 보낸 시각만 보여 준다.
 */
export function FeedbackHistoryArticle({ canReadStudents, entry, phase, target }: { canReadStudents: boolean; entry?: TermFeedback | null; phase: FeedbackPhase; target: FeedbackTarget }) {
  const slot = target.phases.find((item) => item.phase === phase);
  const state = entry?.status === "sent" ? (entry.sentAt ? `${sentDate(entry.sentAt)}에 보호자에게 보냈어요.` : "보호자에게 보냈어요.")
    : entry ? "보호자에게 보내지 않은 초안이에요."
    : slot?.status === "sent" ? "연락 완료로 기록된 단계예요. 저장된 본문은 없어요."
    : "이 단계에 남긴 피드백이 없어요.";
  return (
    <article className={styles.panel} aria-label="피드백 상세">
      <header className={styles.heading}><h2>{canReadStudents ? <Link className={styles.profileLink} to={`/students?student=${encodeURIComponent(target.student.id)}&view=profile`}>{target.student.name}</Link> : target.student.name} · {slot?.phaseLabel}</h2><p>{target.semester.name}</p></header>
      <div className={styles.context}><div><span>수강 과정</span><strong>{target.course.name}</strong></div><div><span>작성 강사</span><strong>{entry?.author.name ?? "기록 없음"}</strong></div>{target.enrollmentStatus !== "enrolled" && <div><span>수강 상태</span><strong>{target.enrollmentStatusLabel}</strong></div>}</div>
      <p className={styles.notice}>{state}</p>
      {entry?.body.trim() && <div className={styles.readBody}>{entry.body}</div>}
    </article>
  );
}
