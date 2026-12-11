import { ArrowDown, ArrowUp, Copy, Eye, Plus, Trash2, X } from "lucide-react";
import type { AssessmentQuestion } from "../../entities/testing/assessment-models";
import { IconButton } from "../../shared/ui/IconButton";
import styles from "./AssessmentEditor.module.css";

export const questionTypeLabels: Record<AssessmentQuestion["type"], string> = { MULTIPLE_CHOICE: "객관식", SHORT_TEXT: "단답", CODE: "코드 입력" };

export const defaultQuestion = (order = 1): AssessmentQuestion => ({
  id: null, type: "MULTIPLE_CHOICE", prompt: "새 진단 문항을 입력하세요.", order, points: 5, starterCode: null, referenceAnswer: null, gradingMethod: "AUTOMATIC",
  options: [{ id: null, content: "보기 1", order: 1, correct: true }, { id: null, content: "보기 2", order: 2, correct: false }],
});

/** 저장 전에 고쳐야 할 점. 서버 검증과 같은 기준을 화면에서 먼저 보여 준다. */
export function questionIssues(question: AssessmentQuestion): string[] {
  const issues: string[] = [];
  if (!question.prompt.trim()) issues.push("문제를 입력해 주세요.");
  if (!(question.points > 0)) issues.push("배점은 1점 이상이어야 합니다.");
  if (question.type === "MULTIPLE_CHOICE") {
    if (question.options.length < 2) issues.push("보기를 2개 이상 만들어 주세요.");
    if (question.options.filter((option) => option.correct).length !== 1) issues.push("정답 보기를 하나 골라 주세요.");
    if (question.options.some((option) => !option.content.trim())) issues.push("빈 보기를 채우거나 지워 주세요.");
  }
  if (question.type === "SHORT_TEXT" && question.gradingMethod === "AUTOMATIC" && !question.referenceAnswer?.trim()) issues.push("자동 채점 정답을 입력해 주세요.");
  return issues;
}

type Props = {
  question: AssessmentQuestion;
  index: number;
  total: number;
  preview: boolean;
  onChange: (next: Partial<AssessmentQuestion>) => void;
  onMove: (direction: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onTogglePreview: () => void;
};

export function AssessmentQuestionEditor({ question, index, total, preview, onChange, onMove, onDuplicate, onDelete, onTogglePreview }: Props) {
  const changeType = (type: AssessmentQuestion["type"]) => onChange({
    type, gradingMethod: type === "CODE" ? "MANUAL" : "AUTOMATIC",
    referenceAnswer: type === "SHORT_TEXT" ? question.referenceAnswer ?? "" : type === "CODE" ? question.referenceAnswer : null,
    options: type === "MULTIPLE_CHOICE" ? (question.options.length >= 2 ? question.options : defaultQuestion().options) : [],
  });
  const updateOptions = (options: AssessmentQuestion["options"]) => onChange({ options: options.map((item, itemIndex) => ({ ...item, order: itemIndex + 1 })) });
  const issues = questionIssues(question);
  // 기존 데이터에 남은 시작 코드는 지우지 않고 보이게 둔다.
  const showStarter = question.type === "CODE" || Boolean(question.starterCode);

  return <section aria-labelledby={`assessment-question-${index}-title`} className={styles.question}>
    <header className={styles.questionHeader}>
      <h3 id={`assessment-question-${index}-title`}>문항 {index + 1}</h3>
      <div className={styles.questionTools}>
        <button aria-pressed={preview} className={["ghost-button", styles.toolButton].join(" ")} onClick={onTogglePreview} type="button"><Eye aria-hidden="true" size={15} /> 학생 화면</button>
        <IconButton disabled={index === 0} label={`문항 ${index + 1} 위로 이동`} onClick={() => onMove(-1)}><ArrowUp aria-hidden="true" size={16} /></IconButton>
        <IconButton disabled={index === total - 1} label={`문항 ${index + 1} 아래로 이동`} onClick={() => onMove(1)}><ArrowDown aria-hidden="true" size={16} /></IconButton>
        <IconButton label={`문항 ${index + 1} 복제`} onClick={onDuplicate}><Copy aria-hidden="true" size={16} /></IconButton>
        <IconButton disabled={total <= 1} label={`문항 ${index + 1} 삭제`} onClick={onDelete}><Trash2 aria-hidden="true" size={16} /></IconButton>
      </div>
    </header>
    {issues.length > 0 && <ul aria-label={`문항 ${index + 1} 확인할 점`} className={styles.issues}>{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
    <div className={styles.questionBody} data-preview={preview}>
      <div className={styles.questionFields}>
        <div className={styles.settingRow}>
          <div aria-label="문항 유형" className={styles.typeSwitch} role="radiogroup">
            {(Object.keys(questionTypeLabels) as AssessmentQuestion["type"][]).map((type) => <button aria-checked={question.type === type} key={type} onClick={() => question.type !== type && changeType(type)} role="radio" type="button">{questionTypeLabels[type]}</button>)}
          </div>
          <label className={styles.points}><span>배점</span><input min={1} onChange={(event) => onChange({ points: Number(event.target.value) })} type="number" value={question.points} /></label>
          {question.type === "SHORT_TEXT" && <label><span>채점 방식</span><select onChange={(event) => onChange({ gradingMethod: event.target.value as AssessmentQuestion["gradingMethod"], referenceAnswer: event.target.value === "MANUAL" ? null : question.referenceAnswer ?? "" })} value={question.gradingMethod}><option value="AUTOMATIC">자동 채점</option><option value="MANUAL">수동 검토</option></select></label>}
          {question.type === "CODE" && <p className={styles.gradingNote}>코드 문항은 강사가 답안을 보고 점수를 줍니다.</p>}
        </div>
        <label className={styles.field}><span>문제</span><textarea onChange={(event) => onChange({ prompt: event.target.value })} rows={4} value={question.prompt} /></label>
        {showStarter && <label className={styles.field}><span>시작 코드</span><textarea className={styles.code} onChange={(event) => onChange({ starterCode: event.target.value || null })} rows={6} spellCheck={false} value={question.starterCode ?? ""} /></label>}
        {question.type === "MULTIPLE_CHOICE" && <fieldset className={styles.options}>
          <legend>보기 · 정답 하나를 고르세요</legend>
          {question.options.map((option, optionIndex) => <div className={styles.option} data-correct={Boolean(option.correct)} key={`${option.id ?? "new"}-${optionIndex}`}>
            <input aria-label={`보기 ${optionIndex + 1} 정답 선택`} checked={Boolean(option.correct)} name={`correct-${index}`} onChange={() => updateOptions(question.options.map((item, itemIndex) => ({ ...item, correct: itemIndex === optionIndex })))} type="radio" />
            <input aria-label={`보기 ${optionIndex + 1}`} onChange={(event) => updateOptions(question.options.map((item, itemIndex) => itemIndex === optionIndex ? { ...item, content: event.target.value } : item))} value={option.content} />
            <IconButton disabled={question.options.length <= 2} label={`보기 ${optionIndex + 1} 삭제`} onClick={() => updateOptions(question.options.filter((_, itemIndex) => itemIndex !== optionIndex))}><X aria-hidden="true" size={16} /></IconButton>
          </div>)}
          <button className={["ghost-button", styles.toolButton].join(" ")} onClick={() => updateOptions([...question.options, { id: null, content: `보기 ${question.options.length + 1}`, order: question.options.length + 1, correct: false }])} type="button"><Plus aria-hidden="true" size={15} /> 보기 추가</button>
        </fieldset>}
        {question.type === "SHORT_TEXT" && question.gradingMethod === "AUTOMATIC" && <label className={styles.field}><span>자동 채점 정답</span><textarea onChange={(event) => onChange({ referenceAnswer: event.target.value })} rows={2} value={question.referenceAnswer ?? ""} /></label>}
        {question.type === "CODE" && <label className={styles.field}><span>검토 참고 답안</span><textarea className={styles.code} onChange={(event) => onChange({ referenceAnswer: event.target.value || null })} rows={6} spellCheck={false} value={question.referenceAnswer ?? ""} /></label>}
      </div>
      {preview && <AssessmentQuestionPreview index={index} question={question} />}
    </div>
  </section>;
}

/** 학생이 응시 화면에서 보게 될 모습. 입력은 막아 두고 정답 표시는 하지 않는다. */
function AssessmentQuestionPreview({ question, index }: { question: AssessmentQuestion; index: number }) {
  return <aside aria-label="학생에게 보이는 모습" className={styles.preview}>
    <p className={styles.previewMeta}>문항 {index + 1} · {questionTypeLabels[question.type]} · {question.points}점</p>
    <p className={styles.previewPrompt}>{question.prompt || "문제를 입력하면 여기에 표시됩니다."}</p>
    {question.starterCode && <pre className={styles.previewCode}><code>{question.starterCode}</code></pre>}
    {question.type === "MULTIPLE_CHOICE" && <ul className={styles.previewOptions}>{question.options.map((option, optionIndex) => <li key={optionIndex}><input aria-label={`미리보기 보기 ${optionIndex + 1}`} disabled type="radio" /> <span>{option.content || `보기 ${optionIndex + 1}`}</span></li>)}</ul>}
    {question.type === "SHORT_TEXT" && <input aria-label="미리보기 답안" disabled placeholder="학생이 답을 입력합니다" />}
    {question.type === "CODE" && <textarea aria-label="미리보기 코드 답안" className={styles.code} disabled placeholder="학생이 코드를 작성합니다" rows={5} />}
  </aside>;
}
