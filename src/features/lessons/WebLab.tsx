import { useEffect, useRef, useMemo, useState } from "react";
import { LessonCodeEditor } from "./LessonCodeEditor";
import { useWebLab } from "./useWebLab";
import type { WebExample } from "./web-lab";
import styles from "./WebLab.module.css";

export default function WebLab({ example, active }: { example: WebExample; active: boolean }) {
  const lab = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(lab.current!);
    return () => observer.disconnect();
  }, []);
  const [code, setCode] = useState(example.code);
  const [revision, restart] = useState(0);
  const [paused, pause] = useState(false);
  const [answers, setAnswers] = useState<string[]>([]);
  const prompts = useMemo(() => Array.from(code.matchAll(/\bprompt\s*\(\s*["']([^"']{0,64})["']/g)).slice(0, 4), [code]);
  const { view, error, inputs, interact } = useWebLab(example, code, active && visible && !paused, revision, answers);
  function reset(original: boolean) {
    if (original) setCode(example.code);
    setAnswers([]);
    restart(r => r + 1);
    pause(false);
  }
  return <section ref={lab} className={styles.lab} aria-label="JavaScript 웹 실습">
    <div className={styles.tools}>
      <button type="button" onClick={() => reset(true)}>원래 코드</button>
      <button type="button" onClick={() => reset(false)}>다시 시작</button>
      <button type="button" onClick={() => pause(!paused)}>{paused ? "자동 실행 켜기" : "중지"}</button>
    </div>
    <LessonCodeEditor fillAvailableSpace language="javascript" ariaLabel="웹 화면 JavaScript 코드" value={code} onChange={setCode} />
    <div className={styles.screen} aria-label="웹 화면" role="region">
      <small>{paused ? "실행을 중지했어요." : "수정하면 자동으로 다시 실행돼요."}
        {code.includes("localStorage") && " 저장한 값은 다시 실행할 때 지워져요."}</small>
      {prompts.map(([_,label],i) => <label key={i}>{label} <input maxLength={512} value={answers[i] ?? ""} onChange={e => {
        const copy = answers.slice(); copy[i] = e.target.value; setAnswers(copy);
      }} /></label>)}
      {error && <p role="alert">{error}</p>}
      {!paused && !error && !view && <p role="status">{code.trim() ? "실행 준비 중…" : "JavaScript 코드를 입력하세요."}</p>}
      {view?.controls.map((node,i) => {
        const text = node.textContent;
        switch (node.tag) {
          case "input": return <input key={i} aria-label={node.id || "입력 " + (i+1)} placeholder={node.placeholder}
            ref={el => { inputs.current[i] = el; }} type={node.numeric ? "number" : "text"} maxLength={node.maxLength}
            defaultValue={node.value} onChange={() => interact(i)} />;
          case "button": return <button type="button" key={i} style={node.style} onClick={() => interact(i)}>{text}</button>;
          case "br": return <br key={i} />;
          case "label": return <span key={i}>{text} </span>;
          case "h2": return <h4 key={i}>{text}</h4>;
          default: return <p key={i} style={node.style}>{text}</p>;
        }
      })}
      <output>{view?.message}</output>
    </div>
  </section>;
}
