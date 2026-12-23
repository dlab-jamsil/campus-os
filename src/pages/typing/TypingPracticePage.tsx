import { Code2, Keyboard, RotateCcw } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./TypingPracticePage.module.css";

const prompts = {
  general: [
    "천천히 정확하게 입력하면 속도는 자연스럽게 따라옵니다.",
    "오늘 배운 내용을 내 말로 설명하면 오래 기억할 수 있습니다.",
    "작은 문제부터 차근차근 해결하는 습관을 만들어 봅시다.",
  ],
  coding: [
    "for number in range(1, 6):\n    print(number)",
    "def greet(name):\n    return f\"안녕, {name}!\"",
    "scores = [80, 95, 72]\naverage = sum(scores) / len(scores)\nprint(average)",
  ],
} as const;
type Mode = keyof typeof prompts;
type Stroke = { code: string; label: string; shift?: boolean };

const keyboardRows = [
  [{ code: "Backquote", main: "`", sub: "~" }, ..."1234567890".split("").map((main) => ({ code: `Digit${main}`, main })), { code: "Minus", main: "-", sub: "_" }, { code: "Equal", main: "=", sub: "+" }, { code: "Backspace", main: "⌫", wide: true }],
  [{ code: "Tab", main: "Tab", wide: true }, ..."QWERTYUIOP".split("").map((main) => ({ code: `Key${main}`, main })), { code: "BracketLeft", main: "[", sub: "{" }, { code: "BracketRight", main: "]", sub: "}" }, { code: "Backslash", main: "\\", sub: "|" }],
  [{ code: "CapsLock", main: "Caps", wide: true }, ..."ASDFGHJKL".split("").map((main) => ({ code: `Key${main}`, main })), { code: "Semicolon", main: ";", sub: ":" }, { code: "Quote", main: "'", sub: "\"" }, { code: "Enter", main: "Enter", wide: true }],
  [{ code: "ShiftLeft", main: "Shift", wide: true }, ..."ZXCVBNM".split("").map((main) => ({ code: `Key${main}`, main })), { code: "Comma", main: ",", sub: "<" }, { code: "Period", main: ".", sub: ">" }, { code: "Slash", main: "/", sub: "?" }, { code: "ShiftRight", main: "Shift", wide: true }],
  [{ code: "Space", main: "Space", space: true }],
] as const;

const koreanLabels: Record<string, string> = {
  KeyQ: "ㅂ", KeyW: "ㅈ", KeyE: "ㄷ", KeyR: "ㄱ", KeyT: "ㅅ", KeyY: "ㅛ", KeyU: "ㅕ", KeyI: "ㅑ", KeyO: "ㅐ", KeyP: "ㅔ",
  KeyA: "ㅁ", KeyS: "ㄴ", KeyD: "ㅇ", KeyF: "ㄹ", KeyG: "ㅎ", KeyH: "ㅗ", KeyJ: "ㅓ", KeyK: "ㅏ", KeyL: "ㅣ",
  KeyZ: "ㅋ", KeyX: "ㅌ", KeyC: "ㅊ", KeyV: "ㅍ", KeyB: "ㅠ", KeyN: "ㅜ", KeyM: "ㅡ",
};

const stroke = (code: string, label: string, shift = false): Stroke => ({ code, label, shift });
const jamo: Record<string, Array<[string, string, boolean?]>> = {
  ㄱ: [["KeyR", "ㄱ"]], ㄲ: [["KeyR", "ㄲ", true]], ㄴ: [["KeyS", "ㄴ"]], ㄷ: [["KeyE", "ㄷ"]], ㄸ: [["KeyE", "ㄸ", true]], ㄹ: [["KeyF", "ㄹ"]], ㅁ: [["KeyA", "ㅁ"]], ㅂ: [["KeyQ", "ㅂ"]], ㅃ: [["KeyQ", "ㅃ", true]], ㅅ: [["KeyT", "ㅅ"]], ㅆ: [["KeyT", "ㅆ", true]], ㅇ: [["KeyD", "ㅇ"]], ㅈ: [["KeyW", "ㅈ"]], ㅉ: [["KeyW", "ㅉ", true]], ㅊ: [["KeyC", "ㅊ"]], ㅋ: [["KeyZ", "ㅋ"]], ㅌ: [["KeyX", "ㅌ"]], ㅍ: [["KeyV", "ㅍ"]], ㅎ: [["KeyG", "ㅎ"]],
  ㅏ: [["KeyK", "ㅏ"]], ㅐ: [["KeyO", "ㅐ"]], ㅑ: [["KeyI", "ㅑ"]], ㅒ: [["KeyO", "ㅒ", true]], ㅓ: [["KeyJ", "ㅓ"]], ㅔ: [["KeyP", "ㅔ"]], ㅕ: [["KeyU", "ㅕ"]], ㅖ: [["KeyP", "ㅖ", true]], ㅗ: [["KeyH", "ㅗ"]], ㅘ: [["KeyH", "ㅗ"], ["KeyK", "ㅏ"]], ㅙ: [["KeyH", "ㅗ"], ["KeyO", "ㅐ"]], ㅚ: [["KeyH", "ㅗ"], ["KeyL", "ㅣ"]], ㅛ: [["KeyY", "ㅛ"]], ㅜ: [["KeyN", "ㅜ"]], ㅝ: [["KeyN", "ㅜ"], ["KeyJ", "ㅓ"]], ㅞ: [["KeyN", "ㅜ"], ["KeyP", "ㅔ"]], ㅟ: [["KeyN", "ㅜ"], ["KeyL", "ㅣ"]], ㅠ: [["KeyB", "ㅠ"]], ㅡ: [["KeyM", "ㅡ"]], ㅢ: [["KeyM", "ㅡ"], ["KeyL", "ㅣ"]], ㅣ: [["KeyL", "ㅣ"]],
  ㄳ: [["KeyR", "ㄱ"], ["KeyT", "ㅅ"]], ㄵ: [["KeyS", "ㄴ"], ["KeyW", "ㅈ"]], ㄶ: [["KeyS", "ㄴ"], ["KeyG", "ㅎ"]], ㄺ: [["KeyF", "ㄹ"], ["KeyR", "ㄱ"]], ㄻ: [["KeyF", "ㄹ"], ["KeyA", "ㅁ"]], ㄼ: [["KeyF", "ㄹ"], ["KeyQ", "ㅂ"]], ㄽ: [["KeyF", "ㄹ"], ["KeyT", "ㅅ"]], ㄾ: [["KeyF", "ㄹ"], ["KeyX", "ㅌ"]], ㄿ: [["KeyF", "ㄹ"], ["KeyV", "ㅍ"]], ㅀ: [["KeyF", "ㄹ"], ["KeyG", "ㅎ"]], ㅄ: [["KeyQ", "ㅂ"], ["KeyT", "ㅅ"]],
};
const initials = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const medials = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const finals = " ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ";

function characterStrokes(character: string): Stroke[] {
  const codePoint = character.charCodeAt(0);
  if (codePoint >= 0xac00 && codePoint <= 0xd7a3) {
    const offset = codePoint - 0xac00;
    const pieces = [initials[Math.floor(offset / 588)], medials[Math.floor((offset % 588) / 28)], finals[offset % 28]].filter((piece) => piece !== " ");
    return pieces.flatMap((piece) => jamo[piece].map(([code, label, shift]) => stroke(code, label, shift)));
  }
  if (character === " ") return [stroke("Space", "Space")];
  if (character === "\n") return [stroke("Enter", "Enter")];
  if (/^[a-z]$/i.test(character)) return [stroke(`Key${character.toUpperCase()}`, character, character === character.toUpperCase())];
  if (/^[0-9]$/.test(character)) return [stroke(`Digit${character}`, character)];
  const punctuation: Record<string, [string, boolean]> = { "`": ["Backquote", false], "~": ["Backquote", true], "-": ["Minus", false], _: ["Minus", true], "=": ["Equal", false], "+": ["Equal", true], "[": ["BracketLeft", false], "{": ["BracketLeft", true], "]": ["BracketRight", false], "}": ["BracketRight", true], "\\": ["Backslash", false], "|": ["Backslash", true], ";": ["Semicolon", false], ":": ["Semicolon", true], "'": ["Quote", false], "\"": ["Quote", true], ",": ["Comma", false], "<": ["Comma", true], ".": ["Period", false], ">": ["Period", true], "/": ["Slash", false], "?": ["Slash", true], "!": ["Digit1", true], "@": ["Digit2", true], "#": ["Digit3", true], "$": ["Digit4", true], "%": ["Digit5", true], "^": ["Digit6", true], "&": ["Digit7", true], "*": ["Digit8", true], "(": ["Digit9", true], ")": ["Digit0", true] };
  const match = punctuation[character];
  return match ? [stroke(match[0], character, match[1])] : [];
}

const toStrokes = (value: string) => Array.from(value).flatMap(characterStrokes);

export function TypingPracticePage() {
  const [mode, setMode] = useState<Mode>("general");
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [keyProgress, setKeyProgress] = useState(0);
  const [completedSpeeds, setCompletedSpeeds] = useState<number[]>([]);
  const keyboardRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const [bulkInput, setBulkInput] = useState(false);
  const startedRef = useRef<number | null>(null);
  const target = prompts[mode][index % prompts[mode].length];
  const targetStrokes = useMemo(() => toStrokes(target), [target]);
  const complete = typed === target;
  const nextStroke = complete ? undefined : targetStrokes[keyProgress];
  const correct = useMemo(() => Array.from(typed).filter((character, characterIndex) => character === target[characterIndex]).length, [target, typed]);
  const elapsedSeconds = startedAt ? Math.max((now - startedAt) / 1000, 1) : 0;
  const accuracy = typed.length === 0 ? null : Math.round((correct / typed.length) * 100);
  const cpm = startedAt ? Math.round(correct / (elapsedSeconds / 60)) : 0;
  const speeds = typed && !bulkInput ? [...completedSpeeds, cpm] : completedSpeeds;
  const best = Math.max(0, ...speeds);
  const average = speeds.length ? Math.round(speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length) : 0;

  useEffect(() => {
    if (!startedAt || complete) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [complete, startedAt]);

  useEffect(() => {
    const input = inputRef.current;
    const keyboard = keyboardRef.current;
    if (!input || !keyboard || document.activeElement !== input || !nextStroke) return;
    const bottom = keyboard.getBoundingClientRect().bottom;
    const viewport = window.visualViewport;
    const height = viewport?.height ?? window.innerHeight;
    if (bottom > height + (viewport?.offsetTop ?? 0) && bottom - input.getBoundingClientRect().top < height) {
      keyboard.scrollIntoView({ block: "nearest" });
    }
  }, [nextStroke, typed]);

  const reset = (nextMode = mode, nextIndex = index) => {
    composing.current = false;
    setBulkInput(false);
    setMode(nextMode); setIndex(nextIndex); setTyped(""); setStartedAt(null); setKeyProgress(0); startedRef.current = null;
  };
  const update = (value: string, input: InputEvent) => {
    const transfer = input.inputType?.startsWith("insertFromPaste") || input.inputType === "insertFromDrop";
    const ime = composing.current || input.isComposing || input.inputType === "insertCompositionText" || input.inputType === "insertFromComposition";
    // 조합 이벤트 없이 받침을 다음 음절로 옮기는 한글 입력기는 두 글자를 한 번에 바꾼다.
    const insertedLength = Math.max(input.data?.length ?? 0, value.length - typed.length);
    if (transfer || (!ime && insertedLength >= 3)) {
      setBulkInput(true);
    }
    if (startedRef.current === null && value.length > 0) { startedRef.current = Date.now(); setStartedAt(startedRef.current); setNow(startedRef.current); }
    const trimmed = value.slice(0, target.length);
    setTyped(trimmed);
    if (target.startsWith(trimmed)) setKeyProgress(toStrokes(trimmed).length);
  };
  const handleKeyDown = (code: string) => {
    if (code === "Backspace") { setKeyProgress((current) => Math.max(0, current - 1)); return; }
    if (nextStroke?.code === code) setKeyProgress((current) => Math.min(current + 1, targetStrokes.length));
  };
  const next = () => {
    if (complete && !bulkInput) setCompletedSpeeds((values) => [...values, cpm]);
    reset(mode, (index + 1) % prompts[mode].length);
  };

  return <section className={styles.page}>
    <p className={styles.guide}>강조된 키를 따라 입력하세요. 문장을 완료한 뒤 Enter를 누르면 다음 문제로 이동합니다.</p>
    <div aria-label="타자 연습 종류" className={styles.tabs} role="group">
      <button aria-pressed={mode === "general"} onClick={() => reset("general", 0)} type="button"><Keyboard aria-hidden="true" size={16} /> 일반 타자</button>
      <button aria-pressed={mode === "coding"} onClick={() => reset("coding", 0)} type="button"><Code2 aria-hidden="true" size={16} /> 코딩 타자</button>
    </div>
    <section aria-label="현재 타자 기록" className={styles.metrics}>
      <small>기록은 새로고침하면 초기화됩니다.</small>
      <dl className={styles.metricList}>
        <div><dt>현재 속도</dt><dd>{typed && !bulkInput ? <>{cpm}<small>타/분</small></> : "—"}</dd></div>
        <div><dt>정확도</dt><dd>{accuracy === null ? "—" : `${accuracy}%`}</dd></div>
        {((complete && !bulkInput) || completedSpeeds.length > 0) && <><div><dt>최고 속도</dt><dd>{best}<small>타/분</small></dd></div>
        <div><dt>평균 속도</dt><dd>{average}<small>타/분</small></dd></div></>}
      </dl>
      <small role="status">{bulkInput ? "한 번에 입력한 문장은 기록에 넣지 않았어요." : ""}</small>
    </section>
    <section className={styles.practice} data-mode={mode}>
      <div className={styles.practiceMeta}><span>{mode === "coding" ? "Python 코딩 타자" : "한글 짧은글"}</span><strong>{typed.length}/{target.length}자 · 오타 {Math.max(0, typed.length - correct)}타 · {elapsedSeconds.toFixed(1)}초</strong></div>
      <div aria-label="연습 문장" className={styles.target} data-mode={mode}>{Array.from(target).map((character, characterIndex) => <span data-state={characterIndex < typed.length ? (typed[characterIndex] === character ? "correct" : "wrong") : characterIndex === typed.length ? "current" : "pending"} key={`${characterIndex}-${character}`}>{character === "\n" ? "↵\n" : character}</span>)}</div>
      <label><span>{mode === "coding" ? "코드를 그대로 입력하세요" : "문장을 입력하세요"}</span>
        <textarea
          ref={inputRef}
          autoCapitalize="off"
          autoCorrect="off"
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={() => { composing.current = false; }}
          onChange={(event) => update(event.target.value, event.nativeEvent as InputEvent)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && complete && !composing.current && !event.nativeEvent.isComposing) {
              event.preventDefault();
              next();
              return;
            }
            handleKeyDown(event.code);
          }}
          placeholder="여기에 입력을 시작하세요"
          spellCheck={false}
          value={typed}
        />
      </label>
      <div className={styles.nextGuide}><span>다음 키</span><strong>{nextStroke?.shift ? "Shift + " : ""}{nextStroke?.label ?? "Enter"}</strong><small>{nextStroke ? "키보드의 강조 위치를 확인하세요" : "Enter를 눌러 다음 문장으로 이동하세요"}</small></div>
      <div ref={keyboardRef} className={styles.keyboardWrap}><div aria-label="가상 키보드" className={styles.keyboard}>{keyboardRows.map((row, rowIndex) => <div className={styles.keyboardRow} key={rowIndex}>{row.map((key) => <span className={styles.key} data-active={nextStroke?.code === key.code || Boolean(nextStroke?.shift && key.code.startsWith("Shift"))} data-space={"space" in key && key.space} data-wide={"wide" in key && key.wide} key={key.code}><small>{"sub" in key ? key.sub : undefined}</small><b>{mode === "general" && koreanLabels[key.code] ? koreanLabels[key.code] : key.main}</b>{mode === "general" && koreanLabels[key.code] && <em>{key.main}</em>}</span>)}</div>)}</div></div>
      <div className={styles.actions}><IconButton label="다시 시작" onClick={() => reset()} type="button"><RotateCcw aria-hidden="true" size={18} /></IconButton><button className="primary-button button-brand" disabled={!complete} onClick={next} type="button">다음 문장</button></div>
    </section>
  </section>;
}
