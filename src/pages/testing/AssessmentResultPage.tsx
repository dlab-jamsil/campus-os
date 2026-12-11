import { CheckCircle2, ChevronLeft, Clock3, HelpCircle, XCircle } from "lucide-react";
import type { AssessmentAnswer, AssessmentAttempt, AssessmentDetail, AssessmentQuestion } from "../../entities/testing/assessment-models";
import styles from "./AssessmentResultPage.module.css";

const answerText = (question: AssessmentQuestion, answer: AssessmentAnswer | undefined) => {
  if (!answer) return "미응답";
  if (question.type === "MULTIPLE_CHOICE") return question.options.find((option) => option.id === answer.selectedOptionId)?.content ?? "선택한 보기";
  return answer.textAnswer ?? answer.codeAnswer ?? "미응답";
};

const resultMeta = (answer: AssessmentAnswer | undefined) => {
  if (!answer) return { icon: HelpCircle, label: "미응답", style: styles.wrong };
  if (answer.correct === null) return { icon: HelpCircle, label: "검토 중", style: styles.review };
  return answer.correct ? { icon: CheckCircle2, label: "정답", style: styles.correct } : { icon: XCircle, label: "오답", style: styles.wrong };
};

export function AssessmentResultPage({ attempt, detail, onExit }: { attempt: AssessmentAttempt; detail: AssessmentDetail; onExit: () => void }) {
  const maximum = attempt.maximumScore ?? detail.questions.reduce((sum, question) => sum + question.points, 0);
  const score = attempt.score ?? 0;
  const percentage = maximum > 0 ? Math.round(score * 100 / maximum) : 0;
  const correctCount = attempt.answers.filter((answer) => answer.correct === true).length;
  const reviewCount = attempt.answers.filter((answer) => answer.correct === null).length;
  return <main className={styles.shell}>
    <section className={styles.result}>
      <button className="back-button" onClick={onExit} type="button"><ChevronLeft size={16} /> 테스트 목록</button>
      <header className={styles.hero}>
        <span>응시 완료</span><h1>진단 테스트 결과</h1><h2>{detail.title}</h2>
        <div className={styles.score}><strong>{score}<small>/{maximum}점</small></strong><em>{percentage}%</em></div>
        <p>{attempt.status === "REVIEW_REQUIRED" ? "자동 채점 결과입니다. 코드 문항은 선생님 검토 후 최종 점수에 반영됩니다." : attempt.status === "EXPIRED" ? "제한 시간이 종료되어 서버에 마지막으로 저장된 답안을 기준으로 표시합니다." : "채점이 완료되었습니다. 아래에서 문항별 결과를 확인하세요."}</p>
        <div className={styles.summary}><span><CheckCircle2 size={17} /> 정답 {correctCount}문항</span>{reviewCount > 0 && <span><Clock3 size={17} /> 검토 중 {reviewCount}문항</span>}<span>총 {detail.questions.length}문항</span></div>
      </header>
      <div className={styles.answers}>
        {detail.questions.map((question, index) => {
          const answer = attempt.answers.find((item) => item.questionId === question.id);
          const meta = resultMeta(answer); const Icon = meta.icon;
          return <article className={[styles.answer, meta.style].join(" ")} key={question.id}>
            <div className={styles.answerHeading}><span><Icon size={19} /> {meta.label}</span><strong>{answer?.awardedPoints ?? 0}/{question.points}점</strong></div>
            <h2>{index + 1}. {question.prompt}</h2>
            <div className={styles.response}><span>내 답안</span>{question.type === "CODE" ? <pre><code>{answerText(question, answer)}</code></pre> : <strong>{answerText(question, answer)}</strong>}</div>
          </article>;
        })}
      </div>
      <button className={`primary-button ${styles.done}`} onClick={onExit} type="button">테스트 목록으로</button>
    </section>
  </main>;
}
