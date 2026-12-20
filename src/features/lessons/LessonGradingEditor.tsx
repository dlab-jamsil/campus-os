import { useLessonFields } from "./LessonValidation";
import { isLessonPracticeCode } from "../../entities/lesson/code-purpose";
import { Plus, Trash2 } from "lucide-react";
import type { LessonContentBlock, LessonGradingRule } from "../../entities/models";
import { SelectControl } from "../../shared/ui/FormControls";
import styles from "./LessonGradingEditor.module.css";

type PythonBlock = Extract<LessonContentBlock, { type: "code" }>;

export function LessonGradingEditor({ blocks, onChange, rules }: {
  blocks: LessonContentBlock[];
  onChange: (rules: LessonGradingRule[]) => void;
  rules: LessonGradingRule[];
}) {
  const field = useLessonFields();
  const pythonBlocks = blocks.filter((block): block is PythonBlock => isLessonPracticeCode(block) && block.language === "python");
  if (pythonBlocks.length === 0 && rules.length === 0) return <p>문제와 실습에서 Python 코드를 추가하면 제출과 채점 규칙을 설정할 수 있습니다.</p>;

  const addRule = (blockId: string) => onChange([...rules, { blockId, tests: [{ input: "", expectedOutput: "" }] }]);
  const updateRule = (blockId: string, update: (rule: LessonGradingRule) => LessonGradingRule) => onChange(
    rules.map((rule) => rule.blockId === blockId ? update(rule) : rule),
  );

  return <section tabIndex={-1} {...field("grading").props} aria-label="채점 테스트" className={styles.editor}>
    {field("grading").error}
    {rules.filter((rule) => !pythonBlocks.some((block) => block.id === rule.blockId)).map((rule, index) => <div key={rule.blockId} role="alert"><p>연결된 코드가 없는 채점 규칙 {index + 1} · 테스트 {rule.tests.length}개</p><button className="ghost-button" onClick={() => onChange(rules.filter((item) => item.blockId !== rule.blockId))} type="button">연결이 끊긴 규칙 해제</button></div>)}
    <div className={styles.blockList}>
      {pythonBlocks.map((block, index) => {
        const rule = rules.find((item) => item.blockId === block.id);
        return <section className={styles.block} key={block.id}>
          <div className={styles.blockHeading}>
            <span>{rule?.comparison === "CODE_LINES" ? "단계에 필요한 코드 줄을 확인합니다." : rule?.comparison === "OUTPUT_CONTAINS" ? "출력에 기대 문장이 순서대로 들어가는지 확인합니다." : "실행 결과를 기대 출력과 비교합니다."}</span>
            {rule
              ? <button className="ghost-button" onClick={() => onChange(rules.filter((item) => item.blockId !== block.id))} type="button"><Trash2 size={15} /> 정답 확인 해제</button>
              : <button className="ghost-button" onClick={() => addRule(block.id)} type="button"><Plus size={15} /> 정답 확인 추가</button>}
          </div>
          {rule && <div className={styles.tests}>
            <label className={styles.comparison}>비교 방식
              <SelectControl value={rule.comparison ?? "EXACT"} onChange={event => updateRule(block.id, current => ({ ...current, comparison: event.target.value as NonNullable<LessonGradingRule["comparison"]> }))}>
                <option value="EXACT">출력 일치</option>
                <option value="OUTPUT_CONTAINS">기대 문장을 순서대로 출력</option>
                <option value="CODE_LINES">따라 만들기 코드 줄 순서</option>
              </SelectControl>
            </label>
            {rule.tests.map((test, testIndex) => <div className={styles.test} key={`${block.id}-${testIndex}`}>
              <span>테스트 {testIndex + 1}</span>
              {rule.comparison !== "CODE_LINES" && <label><span>입력 <small>없으면 비워 두세요</small></span><textarea aria-label={`Python 실습 ${index + 1} 테스트 ${testIndex + 1} 입력`} onChange={(event) => updateRule(block.id, (current) => ({ ...current, tests: current.tests.map((item, itemIndex) => itemIndex === testIndex ? { ...item, input: event.target.value } : item) }))} rows={3} value={test.input} {...field(`block.${block.id}.test.${testIndex}.input`).props} />{field(`block.${block.id}.test.${testIndex}.input`).error}</label>}
              <label><span>{rule.comparison === "CODE_LINES" ? "단계에 필요한 코드" : "기대 출력"}</span><textarea aria-label={`Python 실습 ${index + 1} 테스트 ${testIndex + 1} ${rule.comparison === "CODE_LINES" ? "단계에 필요한 코드" : "기대 출력"}`} onChange={(event) => updateRule(block.id, (current) => ({ ...current, tests: current.tests.map((item, itemIndex) => itemIndex === testIndex ? { ...item, expectedOutput: event.target.value } : item) }))} rows={3} value={test.expectedOutput} {...field(`block.${block.id}.test.${testIndex}.expectedOutput`).props} />{field(`block.${block.id}.test.${testIndex}.expectedOutput`).error}</label>
              <button aria-label={`Python 실습 ${index + 1} 테스트 ${testIndex + 1} 삭제`} className="icon-button" disabled={rule.tests.length === 1} onClick={() => updateRule(block.id, (current) => ({ ...current, tests: current.tests.filter((_, itemIndex) => itemIndex !== testIndex) }))} title={rule.tests.length === 1 ? "제출형 실습에는 테스트가 하나 이상 필요합니다" : undefined} type="button"><Trash2 size={15} /></button>
            </div>)}
            <button className={`ghost-button ${styles.addTest}`} disabled={rule.tests.length >= 20} onClick={() => updateRule(block.id, (current) => ({ ...current, tests: [...current.tests, { input: "", expectedOutput: "" }] }))} type="button"><Plus size={15} /> 테스트 추가</button>
          </div>}
        </section>;
      })}
    </div>
  </section>;
}
