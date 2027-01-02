import { LessonCodeEditor } from "./LessonCodeEditor";
import { CodeTerminal } from "./CodeSessionPanel";
import { useCodeSession } from "./useCodeSession";
import { useRef, useState } from "react";
import type { LessonCodeRunInput, LessonCodeRunResult } from "../../entities/models";
import { HighlightedLessonCode } from "./HighlightedLessonCode";
import styles from "./LessonContentBlocks.module.css";

type Props = Omit<LessonCodeRunInput, "code" | "input"> & {
  runtimeQuery?: import("../../entities/models").LessonCodeRuntimeQuery;
  editable: boolean;
  title: string;
  label: string;
  presentation?: string;
  original: string;
  onRun: (input: LessonCodeRunInput) => Promise<LessonCodeRunResult>;
};

export function InlineExample({ runtimeQuery, editable, title, label, presentation, original, onRun, ...target }: Props) {
  const [code, setCode] = useState(original);
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Pick<LessonCodeRunResult, "ok" | "message" | "output">>();
  const session = useCodeSession();
  const consoleBody = useRef<HTMLDivElement>(null);
  const interactive = target.language === "python" && session.available && runtimeQuery?.data.some(item => item.language === "python" && item.available && item.interactive);
  function change(value: string) {
    setCode(value);
    setResult(undefined);
    session.clear();
  }
  async function run() {
    if (busy) return;
    setBusy(true);
    setResult(undefined);
    try {
      setResult(interactive
        ? await session.start({ ...target, code, input: "", gui: false, screen: [1024, 768] })
        : await onRun({ ...target, code, input }));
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
          onClick={() => change(original)}>원본으로</button>}
        {editable && <button className={styles.openPractice} type="button" disabled={busy} onClick={() => setEditing(!editing)}>{editing ? "수정 끝내기" : "수정"}</button>}
        {busy && interactive ? <button className={styles.openPractice} type="button" onClick={session.stop}>중지</button>
          : <button className={styles.openPractice} type="button" disabled={busy || !code.trim() || runtimeQuery?.isLoading} onClick={run}>{busy ? "실행 중" : "실행"}</button>}
      </span>
    </div>
    {editing ? <section className={styles.exampleEditor} style={{ height: Math.min(440, Math.max(144, code.split("\n").length * 24 + 36)) }}>
      <LessonCodeEditor autoFocus fillAvailableSpace ariaLabel={label + " 수정"} language={target.language} readOnly={busy} value={code} onChange={change} />
    </section>
      : <pre aria-label={label} tabIndex={0}><HighlightedLessonCode code={code} language={target.language} /></pre>}
    {!interactive && <details className={styles.exampleInput}>
      <summary>{input ? "입력값 있음" : "입력값"}</summary>
      <textarea aria-label="입력값" className={styles.exampleField} rows={2} readOnly={busy} value={input} maxLength={10000}
        onChange={event => { setInput(event.target.value); setResult(undefined); }} />
    </details>}
    {interactive && (busy || result) && <section className={styles.exampleTerminal}>
      <strong>터미널</strong>
      <CodeTerminal session={session} output={session.output} running={busy} consoleBody={consoleBody} />
    </section>}
    <section role="status" className={styles.exampleResult}>
      {interactive ? session.status || result?.message : result && <><strong>{result.ok ? "실행 결과" : "실행 오류"}</strong>
        <pre tabIndex={0}>{[!result.ok && result.message, result.output].filter(Boolean).join("\n") || "출력값이 없어요."}</pre></>}
    </section>
  </div>;
}
