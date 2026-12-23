import { useConfirmation } from "../../shared/ui/useConfirmation";
import { useAssessmentClock } from "./useAssessmentClock";
import { useRef, useState } from "react";
import { ChevronLeft, Clock3, LoaderCircle, ShieldCheck } from "lucide-react";
import type { AssessmentAnswerInput, AssessmentAttempt, AssessmentDetail } from "../../entities/testing/assessment-models";
import { formatKoreaShortDate } from "../../shared/lib/korea-date";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { StudentCodeAnswer } from "./StudentCodeAnswer";
import { submissionAnswer, useAssessmentDrafts } from "./useAssessmentDrafts";
import styles from "./StudentAssessmentAttempt.module.css";

const maxClockSkewMs = 60_000;
const deadlineTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function timerText(seconds: number, expiresAt: string | null) {
  if (seconds > 86400) {
    const now = new Date();
    const expiry = expiresAt ? Date.parse(expiresAt) : NaN;
    const delta = expiry - now.getTime();
    if (delta > 0 && Math.abs(delta - seconds * 1000) <= maxClockSkewMs) {
      return `제출 기한 ${formatKoreaShortDate(expiresAt, now)} ${deadlineTime.format(expiry)}`;
    }
    return `남은 시간 ${Math.floor(seconds / 86400)}일 ${Math.floor(seconds % 86400 / 3600)}시간`;
  }
  const clock = [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60];
  return `남은 시간 ${clock.map((part) => String(part).padStart(2, "0")).join(":")}`;
}

type Props = {
  detail: AssessmentDetail;
  attempt: AssessmentAttempt;
  error: Error | null;
  isSubmitting: boolean;
  onBack: () => void;
  onSaveAnswer: (answer: AssessmentAnswerInput) => Promise<unknown>;
  onSubmit: (answers: AssessmentAnswerInput[]) => Promise<unknown>;
  dedicated?: boolean;
  onRefresh?: () => Promise<AssessmentAttempt>;
};

export function StudentAssessmentAttempt({ detail, attempt, error, isSubmitting, onBack, onSaveAnswer, onSubmit, dedicated = false, onRefresh }: Props) {
  const confirm = useConfirmation();
  const { drafts, change, flush, saving, error: saveError, hasUnsaved } = useAssessmentDrafts(attempt, detail.questions, onSaveAnswer);
  const [finishing, setFinishing] = useState(false);
  const inProgress = attempt.status === "IN_PROGRESS";
  const { remainingSeconds, atZero, status, retry } = useAssessmentClock(attempt, onRefresh);
  const answeredCount = detail.questions.filter((question) => (drafts[question.id!] ?? "").trim()).length;
  const allAnswered = answeredCount === detail.questions.length;
  const submitting = finishing || isSubmitting;
  const canFinish = useRef(false); canFinish.current = inProgress && remainingSeconds > 0 && !submitting;
  const finish = async () => {
    if (!allAnswered || !(await confirm({ title: "시험을 종료할까요?", description: "답안을 제출한 뒤에는 수정할 수 없습니다.", confirmLabel: "답안 제출", destructive: false }))) return;
    if (!canFinish.current) return;
    setFinishing(true);
    try { await flush(); await onSubmit(detail.questions.map((question) => submissionAnswer(question, drafts[question.id!] ?? ""))); }
    finally { setFinishing(false); }
  };
  return <article className={["student-preview", "test-student-preview", dedicated ? styles.dedicated : ""].join(" ")}>
    <div className={["preview-toolbar", dedicated ? styles.examToolbar : ""].join(" ")}>{dedicated ? <div className={styles.examIdentity}><ShieldCheck size={18} /><strong>진단 테스트 응시</strong><span>답안은 자동 저장됩니다. 저장 완료를 확인하세요.</span></div> : <button className="back-button" onClick={onBack} type="button"><ChevronLeft size={16} /> 목록으로</button>}<div className="preview-badges">
      {atZero ? <div className={styles.clockNotice} role="status">
        {status === "failed" ? <><span>시간을 확인하지 못했어요</span><button className="ghost-button" onClick={retry} type="button">다시 확인</button></>
          : status === "checking" ? "남은 시간을 다시 확인하고 있어요" : "제한 시간이 종료되었습니다."}
      </div> : <>{inProgress && <span className={styles.timer}><Clock3 size={16} /> {timerText(remainingSeconds, attempt.expiresAt)}</span>}<StatusBadge status={`${detail.questions.length}문항`} /><StatusBadge status="응시 중" />{dedicated && <button className={["primary-button", styles.finishButton].join(" ")} disabled={!inProgress || remainingSeconds === 0 || !allAnswered || submitting} onClick={() => void finish().catch(() => undefined)} type="button">{submitting ? "제출 중…" : "시험 종료"}</button>}</>}
    </div></div>
    <header><h2>{detail.title}</h2><p>{detail.description}</p></header>
    <div className={styles.saveStatus} role="status">{saving ? "답안을 저장하고 있습니다…" : saveError ? "답안 저장에 실패했습니다. 입력 내용은 이 화면에 유지됩니다." : hasUnsaved ? "저장하지 못한 답안이 있습니다." : "답안 저장 완료"}</div>
    {saveError && <div className={styles.saveStatus} role="alert"><span>{saveError.message}</span><button className="ghost-button" disabled={saving || !inProgress} onClick={() => void flush().catch(() => undefined)} type="button">답안 저장 다시 시도</button></div>}
    <span className="sr-only" role="status">{atZero ? "" : remainingSeconds <= 60 ? "남은 시간이 1분 이하입니다." : remainingSeconds <= 300 ? "남은 시간이 5분 이하입니다." : ""}</span>
    <AsyncStateNotice error={error} isLoading={false} isPending={false} />
    {detail.questions.map((question, index) => {
      const questionId = question.id!;
      return <section className="preview-section test-preview-question" key={questionId}>
        <div className="question-preview-title"><h3>{index + 1}. {question.prompt}</h3><div><StatusBadge status={question.type === "MULTIPLE_CHOICE" ? "객관식" : question.type === "SHORT_TEXT" ? "단답" : "코드 입력"} /><StatusBadge status={`${question.points}점`} /></div></div>
        {question.starterCode && <div className="code-cell"><div className="code-label">Q</div><pre><code>{question.starterCode}</code></pre></div>}
        {question.type === "MULTIPLE_CHOICE" ? <div className="answer-grid test-answer-grid">{question.options.map((option, optionIndex) => <button aria-pressed={drafts[questionId] === option.id} className={drafts[questionId] === option.id ? "active" : ""} disabled={!inProgress || remainingSeconds === 0 || submitting} key={option.id} onClick={() => change(questionId, option.id!)} type="button"><span>{optionIndex + 1}</span><strong>{option.content}</strong></button>)}</div>
          : question.type === "CODE" ? <StudentCodeAnswer disabled={!inProgress || remainingSeconds === 0 || submitting} onChange={(value) => change(questionId, value)} value={drafts[questionId] ?? ""} />
            : <label className="student-short-answer"><span>답안</span><input disabled={!inProgress || remainingSeconds === 0 || submitting} onChange={(event) => change(questionId, event.target.value)} placeholder="답을 입력하세요" value={drafts[questionId] ?? ""} /></label>}
      </section>;
    })}
    <div className="test-submit-bar"><span>{answeredCount}/{detail.questions.length} 문항 작성 · 답안은 제출 전까지 이 화면에서 수정할 수 있습니다.</span><button className={["primary-button", styles.finishButton].join(" ")} disabled={!inProgress || remainingSeconds === 0 || !allAnswered || submitting} onClick={() => void finish().catch(() => undefined)} type="button">{submitting ? "제출 중…" : "시험 종료"}</button></div>
    {submitting && <div aria-label="답안을 제출하고 있습니다" aria-live="assertive" className={styles.submissionOverlay} role="status"><div><LoaderCircle aria-hidden="true" size={28} /><strong>답안을 제출하고 있습니다</strong><span>채점 결과를 준비하는 동안 이 화면을 그대로 유지해 주세요.</span></div></div>}
  </article>;
}
