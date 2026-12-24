import { useEffect, useId, useRef } from "react";
import type { MessageDraft } from "../../entities/ai-assist/models";
import { LMS_MAX_BYTES, messageBytes, messageTypeOf } from "../../entities/messages/message-length";
import { warningLabels } from "./message-assist-copy";
import styles from "./MessageDraftAssistant.module.css";

const typeLabel = (type: "SMS" | "LMS") => type === "SMS" ? "단문(SMS)" : "장문(LMS)";
const MAX_LENGTH = 2000;

/** 받은 초안을 고칠 수 있는 제안으로 보여 준다. `본문에 넣기`를 눌러야 편집기가 바뀐다. */
export function MessageDraftResults({ drafts, edits, onEdit, onInsert, onDiscard, target, inputRedacted }: {
  drafts: MessageDraft[];
  edits: string[];
  onEdit: (index: number, value: string) => void;
  onInsert: (index: number) => void;
  onDiscard: () => void;
  target: string;
  inputRedacted: boolean;
}) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  // 만들기 버튼에 있던 초점을 결과로 옮겨 키보드 사용자가 초안을 바로 검토하게 한다.
  useEffect(() => { heading.current?.focus(); }, []);
  return <section className={styles.results} aria-labelledby={`${id}-title`}>
    <div className={styles.resultsHeading}>
      <h5 id={`${id}-title`} ref={heading} tabIndex={-1}>초안 {drafts.length}개</h5>
      <button className="ghost-button" onClick={onDiscard} type="button">초안 버리기</button>
    </div>
    {inputRedacted && <p className={styles.note}>입력에 있던 이름이나 연락처는 가린 뒤 보냈어요.</p>}
    {drafts.map((draft, index) => {
      const text = edits[index] ?? draft.content;
      const edited = text !== draft.content;
      const bytes = edited ? messageBytes(text) : draft.bytes;
      const type = edited ? messageTypeOf(bytes) : draft.messageType;
      const tooLong = text.length > MAX_LENGTH || bytes > LMS_MAX_BYTES;
      const usesNames = /\{\{(?:student|guardian|학생이름|보호자이름)\}\}/.test(text);
      const hintId = `${id}-${index}-hint`;
      return <article className={styles.draft} key={index} aria-label={`초안 ${index + 1}`}>
        <label className={styles.field}><span>초안 {index + 1}{edited ? " (고침)" : ""}</span>
          <textarea aria-describedby={hintId} rows={5} value={text} onChange={event => onEdit(index, event.target.value)} />
        </label>
        <div id={hintId} className={styles.draftMeta}>
          <span>{text.length.toLocaleString("ko-KR")}자 · {bytes.toLocaleString("ko-KR")}byte · {typeLabel(type)}</span>
          {usesNames && <span>{"{{student}}"}·{"{{guardian}}"}에는 받는 분에 맞는 이름이 발송할 때 들어가요.</span>}
          {!edited && draft.warnings.map(warning => <span className={styles.warning} key={warning}>확인 필요 · {warningLabels[warning]}</span>)}
          {tooLong && <span className={styles.error}>2,000자(2,000byte)를 넘어 넣을 수 없어요. 줄여 주세요.</span>}
        </div>
        <button aria-label={`초안 ${index + 1} ${target}에 넣기`} className="primary-button" disabled={tooLong || !text.trim()} onClick={() => onInsert(index)} type="button">{target}에 넣기</button>
      </article>;
    })}
  </section>;
}
