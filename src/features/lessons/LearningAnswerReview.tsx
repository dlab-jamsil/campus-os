import { useState } from "react";
import type { LessonContentBlock } from "../../entities/models";
import type { LessonAnswer } from "../../entities/lesson/learning";
import { answerStatusLabels } from "./LessonQuestion";
import styles from "./LearningStudentPanel.module.css";

const dateLabel = (date: string) => new Date(date).toLocaleString("ko-KR", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const kindLabel = { essay: "서술형", short: "단답형", choice: "객관식" } as const;

export function LearningAnswerReview({ prompt, answer, onReview, feedback, onFeedback, focused }: { feedback: string; onFeedback: (value: string) => void; prompt?: LessonContentBlock; answer: LessonAnswer; focused: boolean; onReview: (approved: boolean, feedback: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const review = async (approved: boolean) => { setBusy(true); setError(""); try { await onReview(approved, feedback); } catch (cause) { setError(cause instanceof Error ? cause.message : "검토를 저장하지 못했습니다."); } finally { setBusy(false); } };
  return <article className={styles.answer} data-focused={focused || undefined} data-answer-id={answer.id} tabIndex={focused ? -1 : undefined}>
    <strong>{kindLabel[answer.kind]} · {answerStatusLabels[answer.status]}</strong><small>{dateLabel(answer.submittedAt)} 제출</small>
    {prompt?.type === "question" && <p>{prompt.prompt}</p>}
    <p className={styles.answerText}>{answer.answer}</p>
    {answer.status === "PENDING" ? <>
      <label>학생에게 남길 피드백<textarea disabled={busy} maxLength={5000} value={feedback} onChange={e => onFeedback(e.target.value)} rows={3} /></label>
      {error && <p role="alert">{error}</p>}
      <div className={styles.actions}><button className="ghost-button" disabled={busy} onClick={() => void review(false)} type="button">다시 작성 요청</button><button className="primary-button" disabled={busy} onClick={() => void review(true)} type="button">{busy ? "저장 중…" : "확인 완료"}</button></div>
    </> : answer.feedback && <p>피드백: {answer.feedback}</p>}
  </article>;
}
