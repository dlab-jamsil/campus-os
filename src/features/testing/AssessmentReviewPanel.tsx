import { StudentLink } from "../../entities/StudyLinks";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useState } from "react";
import type { AssessmentAttempt, ManagedAssessment } from "../../entities/testing/assessment-models";
import styles from "./AssessmentReviewPanel.module.css";

type Props = {
  assessments: ManagedAssessment[];
  attempts: AssessmentAttempt[];
  students: { id: string; label: string; meta: string }[];
  isPending: boolean;
  onReview: (input: { attemptId: string; questionId: string; awardedPoints: number; correct: boolean | null; version: number }) => Promise<unknown>;
};

export function AssessmentReviewPanel({ assessments, attempts, students, isPending, onReview }: Props) {
  const feedback = useActionFeedback();
  const [scores, setScores] = useState<Record<string, string>>({});
  const [correctness, setCorrectness] = useState<Record<string, string>>({});
  const studentNames = new Map(students.map(student => [student.id, [student.label, student.meta].filter(Boolean).join(" · ")]));
  const pendingAttempts = attempts
    .map((attempt) => ({ ...attempt, answers: attempt.answers.filter((answer) => answer.gradingStatus === "REVIEW_REQUIRED") }))
    .filter((attempt) => attempt.answers.length > 0);
  const pendingAnswerCount = pendingAttempts.reduce((count, attempt) => count + attempt.answers.length, 0);
  const findQuestion = (assessmentId: string, questionId: string) => assessments
    .find((item) => item.id === assessmentId)?.versions
    .flatMap((version) => version.questions)
    .find((item) => item.id === questionId) ?? null;

  return <article onChange={feedback.clear} aria-label="검토가 필요한 응시" className={["section-panel", styles.panel].join(" ")}>
    <div className={styles.header}>
      <div><h3>응시 검토</h3><span>코드 답안은 실행하지 않고 선생님이 직접 읽어 점수를 저장합니다.</span></div>
      <strong>{pendingAnswerCount}개 답안</strong>
    </div>
    {feedback.notice}
    {pendingAttempts.length === 0 ? <div className="empty-state">검토할 응시가 없습니다.</div> : <div className={styles.attemptList}>{pendingAttempts.map((attempt) => <section className={["editable-section", styles.attempt].join(" ")} key={attempt.id}>
      <div className={styles.attemptHeader}><strong><StudentLink id={attempt.studentId} name={studentNames.get(attempt.studentId) || "학생 이름 미확인"}/></strong><span>{assessments.find((item) => item.id === attempt.assessmentId)?.title ?? "평가 제목 미확인"} · {attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) + " 제출" : "제출 시각 미확인"}</span></div>
      {attempt.answers.map((answer) => {
        const key = `${attempt.id}:${answer.questionId}`;
        const question = findQuestion(attempt.assessmentId, answer.questionId);
        const rawScore = scores[key] ?? "";
        const score = Number(rawScore);
        const valid = rawScore !== "" && Number.isInteger(score) && score >= 0 && score <= (question?.points ?? Number.MAX_SAFE_INTEGER);
        const correct = correctness[key] === "" || correctness[key] === undefined ? null : correctness[key] === "true";
        return <div className={styles.answer} key={key}>
          <div className={styles.questionHeading}><strong>{question?.prompt ?? "문항 내용 미확인"}</strong><span>{question?.points ?? "?"}점</span></div>
          <div className="code-cell"><div className="code-label">A</div><pre><code>{answer.codeAnswer ?? answer.textAnswer ?? "답안 없음"}</code></pre></div>
          <div className={styles.reviewControls}>
            <label><span>부여 점수</span><input max={question?.points} min={0} onChange={(event) => setScores({ ...scores, [key]: event.target.value })} type="number" value={scores[key] ?? ""} /></label>
            <label><span>정오 판정</span><select onChange={(event) => setCorrectness({ ...correctness, [key]: event.target.value })} value={correctness[key] ?? ""}><option value="">판정 없음</option><option value="true">정답</option><option value="false">오답</option></select></label>
            <button className={["primary-button", styles.saveButton].join(" ")} disabled={!valid || isPending} onClick={() => void feedback.run(() => onReview({ attemptId: attempt.id, questionId: answer.questionId, awardedPoints: score, correct, version: attempt.version }))} type="button">검토 저장</button>
          </div>
        </div>;
      })}
    </section>)}</div>}
  </article>;
}
