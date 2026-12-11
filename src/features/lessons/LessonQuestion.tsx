import { CircleCheck, RotateCcw, Clock3 } from "lucide-react";
import { LessonMedia } from "./LessonMedia";
import { useContext, useId, useRef, useState } from "react";
import type { LessonAnswerRule, LessonQuestionBlock } from "../../entities/lesson/learning";
import { LessonLearningContext } from "./lesson-learning-context";
import styles from "./LessonQuestion.module.css";

export const answerStatusLabels = { CORRECT: "정답", INCORRECT: "다시 풀기", PENDING: "선생님 확인 대기", APPROVED: "확인 완료", REVISION: "다시 작성해 주세요" };
export function LessonQuestion({ block, lessonId, unitId, ready = true, onGraded, allowResubmit = false, previewRule }: { onGraded?: (passed: boolean) => void; previewRule?: LessonAnswerRule; allowResubmit?: boolean; block: LessonQuestionBlock; lessonId?: string; unitId?: string; ready?: boolean }) {
  const { access, isStudent, answers, onAnswered, drafts, updateDraft } = useContext(LessonLearningContext);
  const descriptionId = useId();
  const saved = answers?.find(a => a.blockId === block.id);
  const [previewDraft, setPreviewDraft] = useState<string | null>(null);
  const draftKey = `${lessonId}:${unitId}:${block.id}`;
  const draft = isStudent ? drafts?.[draftKey] ?? null : previewDraft;
  const setDraft = (value: string | null) => { if (isStudent && updateDraft) updateDraft(draftKey, value); else setPreviewDraft(value); };
  const [trial, setTrial] = useState<string>("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const submission = useRef<{ answer: string; id: string } | null>(null);
  const pad = block.padStarter !== undefined;
  const label = pad ? "자유 연습장" : block.kind === "choice" ? "객관식" : block.kind === "short" ? "단답형" : "서술형";
  const value = draft ?? saved?.answer ?? block.padStarter ?? "";
  const locked = !ready || pending || Boolean(!pad && !(allowResubmit && block.kind !== "essay") && saved && ["PENDING", "APPROVED", "CORRECT"].includes(saved.status));
  const submit = async () => {
    if (!ready || !access || !lessonId || !unitId || pending) return;
    setPending(true); setError("");
    if (submission.current?.answer !== value) submission.current = { answer: value, id: crypto.randomUUID() };
    try { const answer = await access.submit({ lessonId, unitId, blockId: block.id, answer: value, submissionId: submission.current.id }); onGraded?.(answer.status === "CORRECT" || answer.status === "APPROVED"); await onAnswered?.(); submission.current = null; setDraft(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "답안을 저장하지 못했습니다. 다시 시도해 주세요."); }
    finally { setPending(false); }
  };
  return <section className={styles.question} aria-label={`${label} 문제`}>
    <div className={styles.heading}><strong>{label}</strong></div>
    <fieldset disabled={locked}><legend>{block.prompt || (block.promptImage ? "그림을 보고 답하세요." : "아직 작성 중인 문제입니다.")}</legend>
      {block.promptImage && <LessonMedia {...block.promptImage} />}
      {block.kind === "choice" ? block.choices.map((choice,index) => <label className={styles.choice} key={index}><input type="radio" name={`question-${unitId}-${block.id}`} checked={value === choice} onChange={() => { setTrial(""); setDraft(choice); }} aria-label={choice || `보기 ${index + 1}`} aria-describedby={block.choiceImages?.[index]?.alt.trim() ? `${descriptionId}-${index}` : undefined} /><span aria-hidden="true" className={styles.optionNumber}>{index+1}</span><span className={styles.choiceContent}><span>{choice}</span>{block.choiceImages?.[index]?.alt.trim() && <span className="sr-only" id={`${descriptionId}-${index}`}>{block.choiceImages[index]!.alt}</span>}{block.choiceImages?.[index] && <LessonMedia {...block.choiceImages[index]!} />}</span></label>) : <label><span className="sr-only">답안</span><textarea aria-label="답안" maxLength={pad ? 4000 : 10000} rows={block.kind === "essay" ? 5 : 2} value={value} onChange={event => {setTrial(""); setDraft(event.target.value);}} /></label>}
      {pad && block.padStarter && <button type="button" className="ghost-button" onClick={()=>setDraft(block.padStarter!)}>처음 글로 되돌리기</button>}
    </fieldset>
    {!ready && <p role="status">선생님이 준비 중인 문제예요. 다른 문제를 풀어 보세요.</p>}
    {saved && <p role="status" data-status={saved.status}>{saved.status === "CORRECT" || saved.status === "APPROVED" ? <CircleCheck size={18} aria-hidden="true"/> : saved.status === "PENDING" ? <Clock3 size={18} aria-hidden="true"/> : <RotateCcw size={18} aria-hidden="true"/>}{pad ? "제출 완료" : answerStatusLabels[saved.status]}{saved.feedback && ` · ${saved.feedback}`}</p>}
    {error && <p role="alert">{error}</p>}
    {!isStudent && previewRule && <button className="primary-button" type="button" disabled={!value.trim()} onClick={()=>{
      const normalize = (answer:string) => {
        let text=answer.trim().normalize("NFC"); if(previewRule.compactText) text=text.replace(/\s+/g,"").replace(/[‘’]/g,"'").replace(/[“”]/g,'"');
        return block.kind==="choice" || previewRule.caseSensitive ? text : text.toLowerCase();
      };
      setTrial(previewRule.acceptedAnswers.some(candidate=>normalize(candidate)===normalize(value)) ? "정답입니다." : "다시 풀어 보세요.");
    }}>답 확인</button>}
    {trial && <p role="status">{trial}</p>}
    {isStudent && <button className="primary-button" type="button" disabled={locked || !value.trim() || (pad && !saved && value === block.padStarter) || !access} onClick={() => void submit()}>{pending ? "확인 중…" : pad ? "연습장 제출" : block.kind === "essay" ? "선생님께 제출" : "채점하기"}</button>}
  </section>;
}
