import { CheckCircle2, ChevronLeft, Clock3, HelpCircle, XCircle } from "lucide-react";
import type { AssessmentAnswer, AssessmentAttempt, AssessmentDetail, AssessmentQuestion } from "../../entities/testing/assessment-models";
import styles from "./AssessmentResultPage.module.css";

const answerText = (question: AssessmentQuestion, answer: AssessmentAnswer | undefined) => {
  if (!answer) return "미응답";
  if (question.type === "MULTIPLE_CHOICE") return question.options.find((option) => option.id === answer.selectedOptionId)?.content ?? "선택한 보기";
  return answer.textAnswer ?? answer.codeAnswer ?? "미응답";
};

const needsReview = (answer: AssessmentAnswer) => answer.gradingStatus === "REVIEW_REQUIRED" || answer.correct === null;

const resultMeta = (answer: AssessmentAnswer | undefined) => {
  if (!answer) return { icon: HelpCircle, label: "미응답", style: styles.wrong };
  if (needsReview(answer)) return { icon: HelpCircle, label: "검토 중", style: styles.review };
  return answer.correct ? { icon: CheckCircle2, label: "정답", style: styles.correct } : { icon: XCircle, label: "오답", style: styles.wrong };
};

export function AssessmentResultPage({ attempt, detail, onExit }: { attempt: AssessmentAttempt; detail: AssessmentDetail; onExit: () => void }) {
  const maximum = attempt.maximumScore ?? detail.questions.reduce((sum, question) => sum + question.points, 0);
  const score = attempt.score ?? 0;
  const percentage = maximum > 0 ? Math.round(score * 100 / maximum) : 0;
  const correctCount = attempt.answers.filter((answer) => answer.correct === true).length;
  const answers = new Map<string | null, AssessmentAnswer>(attempt.answers.map((answer) => [answer.questionId, answer]));
  const pending = detail.questions.filter((question) => {
    const answer = answers.get(question.id);
    return answer && needsReview(answer);
  });
  const reviewing = attempt.status === "REVIEW_REQUIRED" || pending.length > 0;
  const pendingPoints = pending.reduce((sum, question) => sum + question.points, 0);
  const automatic = detail.questions.filter((question) => question.gradingMethod === "AUTOMATIC");
  const autoMaximum = automatic.reduce((sum, question) => sum + question.points, 0);
  const autoScore = automatic.reduce((sum, question) => sum + (answers.get(question.id)?.awardedPoints ?? 0), 0);
  return <main className={styles.shell}>
    <section className={styles.result}>
      <button className="back-button" onClick={onExit} type="button"><ChevronLeft size={16} /> 테스트 목록</button>
      <header className={styles.hero}>
        <h1>진단 테스트 결과</h1><h2>{detail.title}</h2>
        {reviewing ? <>
          {autoMaximum > 0 && <strong className={styles.automatic}>자동 채점 {autoScore}/{autoMaximum}점</strong>}
          <strong className={styles.pending}>
            <Clock3 size={18} />
            {pending.length > 0 && `${pending.every((question) => question.type === "CODE") ? "코드 " : ""}${pending.length}문항(${pendingPoints}점) `}선생님 검토 중
          </strong>
        </> : <div className={styles.score}><strong>{score}<small>/{maximum}점</small></strong><em>{percentage}%</em></div>}
        {attempt.status === "EXPIRED" && <p>제한 시간이 끝나 마지막으로 저장한 답안을 기준으로 채점해요.</p>}
        <div className={styles.summary}><span><CheckCircle2 size={17} /> 정답 {correctCount}문항</span><span>총 {detail.questions.length}문항</span></div>
      </header>
      <div className={styles.answers}>
        {detail.questions.map((question, index) => {
          const answer = answers.get(question.id);
          const meta = resultMeta(answer); const Icon = meta.icon;
          return <article className={[styles.answer, meta.style].join(" ")} key={question.id}>
            <div className={styles.answerHeading}><span><Icon size={19} /> {meta.label}</span><strong>{answer && needsReview(answer) ? "배점 " : `${answer?.awardedPoints ?? 0}/`}{question.points}점</strong></div>
            <h2>{index + 1}. {question.prompt}</h2>
            <div className={styles.response}><span>내 답안</span>{question.type === "CODE" ? <pre><code>{answerText(question, answer)}</code></pre> : <strong>{answerText(question, answer)}</strong>}</div>
          </article>;
        })}
      </div>
      <button className={`primary-button ${styles.done}`} onClick={onExit} type="button">테스트 목록으로</button>
    </section>
  </main>;
}
