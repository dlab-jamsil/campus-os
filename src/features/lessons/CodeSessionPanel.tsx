import { Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { useCodeSession } from "./useCodeSession";
import styles from "./CodeSessionPanel.module.css";

type Session = ReturnType<typeof useCodeSession>;
export function CodeSessionOptions({ gui, onGui, screen, onScreen, disabled }: { gui: boolean; onGui: (value: boolean) => void; screen: string; onScreen: (value: string) => void; disabled: boolean }) {
  return <details className={styles.options}>
    <summary data-disclosure="">실행 설정</summary>
    <div>
      <label><input type="checkbox" checked={gui} disabled={disabled} onChange={event => onGui(event.target.checked)} /> turtle · tkinter 화면 사용</label>
      {gui && <label>해상도 <select aria-label="실행 화면 해상도" value={screen} disabled={disabled} onChange={event => onScreen(event.target.value)}><option value="800,600">800 × 600</option><option value="1024,768">1024 × 768</option><option value="1280,960">1280 × 960</option></select></label>}
    </div>
  </details>;
}

type Props = {
  editor: ReactNode; actions: ReactNode; feedback: ReactNode; session: Session;
  gui: boolean; running: boolean; output: string; status: string; error: boolean;
};
export function CodeSessionWorkspace({ editor, actions, feedback, session, gui, running, output, status, error }: Props) {
  const id = useId();
  const workspace = useRef<HTMLDivElement>(null);
  const consoleBody = useRef<HTMLDivElement>(null);

  const drag = useRef<{ y: number; split: number; height: number } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [split, setSplit] = useState(55);
  const [tab, setTab] = useState<"console" | "screen">("console");

  const [fit, setFit] = useState(true);
  const started = useRef(false);
  useEffect(() => {
    if (running && !started.current) { setTab(gui ? "screen" : "console"); }
    started.current = running;
  }, [running, gui]);
  const resize = (value: number) => setSplit(Math.max(25, Math.min(75, value)));
  return <div className={styles.workspace} ref={workspace} style={{ gridTemplateRows: expanded ? "0 0 auto minmax(160px, 1fr)" : `minmax(120px, ${split}fr) 12px auto minmax(160px, ${100 - split}fr)` }}>
    <div className={styles.editor} hidden={expanded}><div className={styles.file}>main.py</div>{editor}</div>
    <div hidden={expanded} role="separator" aria-label="코드와 결과 영역 크기 조절" aria-controls={`${id}-results`} aria-orientation="horizontal" aria-valuemin={25} aria-valuemax={75} aria-valuenow={Math.round(split)} tabIndex={0} className={styles.divider}
      onDoubleClick={() => setSplit(55)}
      onPointerDown={event => { if (event.button !== 0) return; event.preventDefault(); event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId); drag.current = { y: event.clientY, split, height: workspace.current?.clientHeight ?? 600 }; }}
      onPointerMove={event => { if (drag.current) resize(drag.current.split + (event.clientY - drag.current.y) / drag.current.height * 100); }}
      onPointerUp={event => { drag.current = null; event.currentTarget.releasePointerCapture(event.pointerId); }}
      onPointerCancel={() => { drag.current = null; }}
      onKeyDown={event => { const next = event.key === "ArrowUp" ? split - 5 : event.key === "ArrowDown" ? split + 5 : event.key === "Home" ? 25 : event.key === "End" ? 75 : undefined; if (next !== undefined) { event.preventDefault(); resize(next); } }} />
    <div className={styles.toolbar}>{actions}{feedback}</div>
    <section id={`${id}-results`} className={styles.results} aria-label="실행 결과">
      <div className={styles.resultHeader}><div className={styles.tabs} role="tablist" aria-label="실행 결과 보기" onKeyDown={event => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault(); const next = event.key === "Home" ? "console" : event.key === "End" ? "screen" : tab === "console" ? "screen" : "console";
        setTab(next); event.currentTarget.querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)?.focus();
      }}>
        {([ ["console", "콘솔"], ["screen", "실행 화면"] ] as const).map(([value, label]) => <button type="button" role="tab" key={value} data-tab={value} id={`${id}-${value}-tab`} aria-selected={tab === value} aria-controls={`${id}-${value}`} tabIndex={tab === value ? 0 : -1} onClick={() => setTab(value)}>{label}</button>)}
      </div>
        {tab === "screen" && gui && <label className={styles.fit}><input type="checkbox" checked={fit} onChange={event => { setFit(event.target.checked); session.scale(event.target.checked); }} /> 화면 맞춤</label>}
        <button className={styles.expand} type="button" aria-label={expanded ? "결과 축소" : "결과 확대"} title={expanded ? "결과 축소" : "결과 확대"} aria-controls={`${id}-results`} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}</button>
      </div>
      <div className={styles.status} role="status" data-error={error}>{status}</div>
      {error && <div className={styles.recovery}>
        {tab === "screen" && output && <button type="button" onClick={() => { setTab("console"); requestAnimationFrame(() => consoleBody.current?.focus()); }}>오류 내용 보기</button>}
        <button type="button" onClick={() => { setExpanded(false); requestAnimationFrame(() => workspace.current?.querySelector<HTMLElement>('[contenteditable="true"]')?.focus()); }}>코드 수정</button>
      </div>}
      <div role="tabpanel" id={`${id}-console`} aria-labelledby={`${id}-console-tab`} hidden={tab !== "console"} className={styles.console}>
        <CodeTerminal session={session} output={output} running={running} visible={tab === "console"} consoleBody={consoleBody} />
      </div>
      <div role="tabpanel" id={`${id}-screen`} aria-labelledby={`${id}-screen-tab`} hidden={tab !== "screen"} className={styles.gui}>
        <div className={styles.screen} ref={session.screen} aria-label="Python 실행 화면" />
        {(!gui || !running) && <p>{gui ? "실행하면 여기에서 그림과 창을 조작할 수 있습니다." : "실행 설정에서 turtle · tkinter 화면 사용을 켜 주세요."}</p>}
      </div>
    </section>
  </div>;
}

export function CodeTerminal({ session, output, running, visible = true, consoleBody }: {
  session: Session; output: string; running: boolean; visible?: boolean; consoleBody: React.RefObject<HTMLDivElement | null>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [input, setInput] = useState("");
  useEffect(() => { if (!running) setInput(""); }, [running]);
  useEffect(() => {
    if (visible && session.ready && document.activeElement?.getAttribute("role") !== "tab") inputRef.current?.focus();
  }, [session.ready, visible]);
  useEffect(() => {
    const pane = consoleBody.current;
    if (pane) pane.scrollTop = pane.scrollHeight;
  }, [output, running, visible]);
  return (
        <div className={styles.consoleBody} ref={consoleBody} aria-label="터미널" tabIndex={0} onClick={() => { if (session.ready && !window.getSelection()?.toString()) inputRef.current?.focus(); }}>
          <span className={styles.output}>{output || (!running ? "실행 버튼을 눌러 코드를 확인하세요.\n" : "")}</span>
          {running && <input ref={inputRef} className={styles.consoleInput} style={{ width: `${Math.max(8, input.length + 2)}ch` }} aria-label="콘솔 입력" autoComplete="off" spellCheck={false} maxLength={1000} value={input} disabled={!session.ready} onChange={event => setInput(event.target.value)} onKeyDown={event => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); if (session.send(input)) setInput(""); }
          }} />}
        </div>
  );
}
