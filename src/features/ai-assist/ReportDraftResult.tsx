import { useEffect, useId, useRef } from "react";
import type { ReportDraftBlock, ReportDraftSource } from "../../entities/ai-assist/models";
import type { ReportTemplateSection } from "../../entities/report-template/models";
import { maskTokenPattern } from "../../entities/portal-report/block-content";
import { applyProblem, draftLimit, kindNotes, numbersIn, reportWarningLabels, sourceLabels, type ApplyMode, type DraftableBlock } from "./report-assist-copy";
import styles from "./ReportDraftAssistant.module.css";

/**
 * 받은 블록 초안을 고칠 수 있는 제안으로 보여 준다. `바꾸기`·`아래에 덧붙이기`를 눌러야 작성기 값이 바뀌고,
 * 저장은 작성기의 `리포트 저장`으로만 한다.
 */
export function ReportDraftResult({ block, section, label, draft, text, sourcesUsed, inputRedacted, disabled, onEdit, onApply, onDiscard }: {
  block: DraftableBlock;
  section: ReportTemplateSection | undefined;
  label: string;
  draft: ReportDraftBlock;
  text: string;
  sourcesUsed: Array<ReportDraftSource | "TEACHER_NOTE">;
  inputRedacted: boolean;
  /** 리포트 저장 중이거나 저장 충돌을 고르는 중이면 넣지 않는다. */
  disabled: boolean;
  onEdit: (text: string) => void;
  onApply: (mode: ApplyMode) => void;
  onDiscard: () => void;
}) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  // 만들기 버튼에 있던 초점을 결과로 옮겨 키보드 사용자가 초안을 바로 검토하게 한다.
  useEffect(() => { heading.current?.focus(); }, []);
  const limit = draftLimit(block, section);
  const edited = text !== draft.text;
  const numbers = draft.warnings.includes("NUMBER_NOT_IN_SOURCE") ? numbersIn(text) : { shown: [], more: 0 };
  const masked = draft.warnings.includes("MASK_TOKEN_REMAINING") && maskTokenPattern.test(text);
  const replaceProblem = applyProblem(block, section, text, "replace");
  const appendProblem = applyProblem(block, section, text, "append");
  const problem = replaceProblem ?? appendProblem;
  const note = kindNotes[draft.kind];
  return <section className={styles.result} aria-labelledby={`${id}-title`}>
    <h5 id={`${id}-title`} ref={heading} tabIndex={-1}>받은 초안</h5>
    <p className={styles.review}>AI가 고른 자료로 쓴 초안이에요. 사실과 숫자를 확인한 뒤 넣고, 보호자에게 공개하기 전에 직접 확인해 주세요.</p>
    {sourcesUsed.length > 0 && <p className={styles.note}>사용한 자료: {sourcesUsed.map(source => sourceLabels[source]).join(", ")}</p>}
    {inputRedacted && <p className={styles.note}>메모에 있던 이름이나 연락처는 가린 뒤 보냈어요.</p>}
    <label className={styles.field}><span>{label} 초안{edited ? " (고침)" : ""}</span>
      <textarea aria-describedby={`${id}-meta`} rows={6} value={text} onChange={event => onEdit(event.target.value)} />
    </label>
    <div id={`${id}-meta`} className={styles.meta}>
      <span data-over={text.length > limit || undefined}>{text.length.toLocaleString("ko-KR")} / {limit.toLocaleString("ko-KR")}자</span>
      {note && <span>{note}</span>}
      {numbers.shown.length > 0 && <span className={styles.warning} data-warning="number">확인 필요 · 초안에 나온 숫자: {numbers.shown.join(", ")}{numbers.more ? ` 외 ${numbers.more}개` : ""}. {reportWarningLabels.NUMBER_NOT_IN_SOURCE}</span>}
      {masked && <span className={styles.warning}>확인 필요 · {reportWarningLabels.MASK_TOKEN_REMAINING}</span>}
      {problem && <span className={styles.error}>{problem}</span>}
    </div>
    <div className={styles.resultActions}>
      <button aria-label={`${label} 초안으로 바꾸기`} className="primary-button" disabled={disabled || !!replaceProblem} onClick={() => onApply("replace")} type="button">바꾸기</button>
      <button aria-label={`${label} 아래에 초안 덧붙이기`} className="ghost-button" disabled={disabled || !!appendProblem} onClick={() => onApply("append")} type="button">아래에 덧붙이기</button>
      <button className="ghost-button" onClick={onDiscard} type="button">초안 버리기</button>
    </div>
  </section>;
}
