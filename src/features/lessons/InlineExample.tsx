import { useState } from "react";
import type { LessonCodeRunInput, LessonCodeRunResult } from "../../entities/models";
import { HighlightedLessonCode } from "./HighlightedLessonCode";
import styles from "./LessonContentBlocks.module.css";

type Props = Omit<LessonCodeRunInput, "code" | "input"> & {
  editable: boolean;
  title: string;
  label: string;
  presentation?: string;
  original: string;
  onRun: (input: LessonCodeRunInput) => Promise<LessonCodeRunResult>;
};

export function InlineExample({ editable, title, label, presentation, original, onRun, ...target }: Props) {
  const [code, setCode] = useState(original);
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Pick<LessonCodeRunResult, "ok" | "message" | "output">>();
  async function run() {
    if (busy) return;
    setBusy(true);
    setResult(undefined);
    try {
      setResult(await onRun({ ...target, code, input }));
    } catch {
      setResult({ ok: false, message: "실행하지 못했어요. 잠시 후 다시 실행해 주세요.", output: "" });
    } finally {
      setBusy(false);
    }
  }

  return <div className={styles.codeBlock} data-presentation={presentation} role="group" aria-label={title}>
    <div className={styles.exampleBar}>
      <strong>{title}</strong>
      <span>
        {code !== original && <button type="button" className={styles.openPractice} disabled={busy}
          onClick={() => { setCode(original); setResult(undefined); }}>원본으로</button>}
        {editable && <button className={styles.openPractice} type="button" onClick={() => setEditing(!editing)}>{editing ? "수정 끝내기" : "수정"}</button>}
        <button className={styles.openPractice} type="button" disabled={busy || !code.trim()} onClick={run}>{busy ? "실행 중" : "실행"}</button>
      </span>
    </div>
    {editing ? <textarea aria-label={label + " 수정"} className={styles.exampleField} spellCheck={false} wrap="off"
      rows={Math.min(18, Math.max(3, code.split("\n").length))} readOnly={busy} value={code}
      onChange={event => { setCode(event.target.value); setResult(undefined); }} />
      : <pre aria-label={label} tabIndex={0}><HighlightedLessonCode code={code} language={target.language} /></pre>}
    <details className={styles.exampleInput}>
      <summary>{input ? "입력값 있음" : "입력값"}</summary>
      <textarea aria-label="입력값" className={styles.exampleField} rows={2} readOnly={busy} value={input} maxLength={10000}
        onChange={event => { setInput(event.target.value); setResult(undefined); }} />
    </details>
    <section role="status" className={styles.exampleResult}>
      {result && <><strong>{result.ok ? "실행 결과" : "실행 오류"}</strong>
        <pre tabIndex={0}>{[!result.ok && result.message, result.output].filter(Boolean).join("\n") || "출력값이 없어요."}</pre></>}
    </section>
  </div>;
}
