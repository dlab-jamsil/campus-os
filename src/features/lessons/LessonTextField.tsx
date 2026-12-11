import { useId, useRef } from "react";
import { useLessonFields } from "./LessonValidation";
import { LessonInlineText } from "./LessonInlineText";
import { LessonTextToolbar } from "./LessonTextToolbar";
import { useLessonTextHistory } from "./useLessonTextHistory";
import styles from "./LessonTextField.module.css";

export function LessonTextField({ blockId, field: name, label, value, onChange, rows = 4, singleLine = false, hint }: { blockId: string; field: string; label: string; value: string; onChange: (value: string) => void; rows?: number; singleLine?: boolean; hint?: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const history = useLessonTextHistory(input, value, onChange);
  const field = useLessonFields(`block.${blockId}.`)(name);
  const props = { ...field.props, id, "aria-label": label, value, onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => history.change(event.target.value), onKeyDown: history.onKeyDown };
  return <div className={styles.field}>
    <label htmlFor={id}><span>{label}{hint && <small> · {hint}</small>}</span></label>
    {singleLine ? <input {...props} ref={element => { input.current = element; }} /> : <textarea {...props} ref={element => { input.current = element; }} rows={rows} />}
    <LessonTextToolbar input={input} value={value} onChange={history.change} label={label} />
    {field.error}
    {value && <div className={styles.preview} role="region" aria-label={`${label} 서식 미리보기`}><LessonInlineText text={value} /></div>}
  </div>;
}
