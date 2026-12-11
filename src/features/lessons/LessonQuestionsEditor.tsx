import { useLessonFields } from "./LessonValidation";
import type { LessonAnswerRule, LessonQuestionBlock } from "../../entities/lesson/learning";
import type { LessonContentBlock } from "../../entities/models";
import styles from "./LessonQuestion.module.css";
export function LessonQuestionsEditor({ blocks, rules, onChange }: { blocks: LessonContentBlock[]; rules: LessonAnswerRule[]; onChange: (rules: LessonAnswerRule[]) => void }) {
  const field = useLessonFields();
  const questions = blocks.filter((b): b is LessonQuestionBlock => b.type === "question");
  const update = (id: string, patch: Partial<LessonAnswerRule>) => onChange([...rules.filter(r => r.blockId !== id), { blockId: id, acceptedAnswers: [], caseSensitive: false, ...rules.find(r => r.blockId === id), ...patch }]);
  return <section className={styles.authoring} aria-label="문제 정답 설정">
    <h3>정답 설정</h3>
    {questions.length === 0 && <p>문제 유형을 선택하면 본문에서 내용을 작성할 수 있습니다. 작성 후 이곳에서 정답을 설정하세요.</p>}
    {questions.map(q => { const rule = rules.find(r => r.blockId === q.id); return <section className={styles.question} key={q.id}>
      <strong>{q.prompt || "문제 내용을 입력해 주세요"}</strong>
      {q.padStarter !== undefined ? <p>학생이 글을 작성해 제출하면 바로 완료됩니다.</p> : q.kind === "essay" ? <p>학생이 제출하면 학습 현황에 확인 대기로 표시됩니다. 교사가 확인하면 완료됩니다.</p> : <>
        {q.kind === "choice" ? <label>정답<select {...field(`block.${q.id}.answers`).props} aria-label={`${q.prompt} 정답`} value={rule?.acceptedAnswers[0] ?? ""} onChange={e => update(q.id, { acceptedAnswers: e.target.value ? [e.target.value] : [] })}><option value="">정답 선택</option>{q.choices.map((choice,index) => <option key={index} value={choice}>{choice}</option>)}</select>{field(`block.${q.id}.answers`).error}</label> : <><label>허용 정답 (한 줄에 하나)<textarea {...field(`block.${q.id}.answers`).props} aria-label={`${q.prompt} 허용 정답`} value={rule?.acceptedAnswers.join("\n") ?? ""} onChange={e => update(q.id, { acceptedAnswers: e.target.value.split("\n") })} rows={3} />{field(`block.${q.id}.answers`).error}</label><label className={styles.choice}><input type="checkbox" checked={rule?.caseSensitive ?? false} onChange={e => update(q.id, { caseSensitive: e.target.checked })} />대소문자 구분</label><label className={styles.choice}><input type="checkbox" checked={rule?.compactText ?? false} onChange={e=>update(q.id,{compactText:e.target.checked})}/>모든 공백과 따옴표 모양 무시</label><p>앞뒤 공백은 무시합니다. 의미가 같은 다른 표현은 허용 정답에 추가해 주세요.</p></>}
      </>}
    </section>; })}
  </section>;
}
