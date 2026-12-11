import { useId, useState } from "react";
import { isLessonFontSize, LESSON_FONT_MIN, LESSON_FONT_MAX } from "../../entities/lesson/inline-size";
import { Bold, Code, Italic, RemoveFormatting, Strikethrough } from "lucide-react";
import { flushSync } from "react-dom";
import type { KeyboardEvent, RefObject } from "react";
import { formatLessonSelection, lessonTextColors, type InlineFormat } from "../../entities/lesson/inline-format";
import { IconButton } from "../../shared/ui/IconButton";
import styles from "./LessonTextToolbar.module.css";

type TextInput = HTMLInputElement | HTMLTextAreaElement;
export function applyLessonFormat(input: TextInput | null, value: string, onChange: (value: string) => void, format: InlineFormat) {
  if (!input) return;
  const next = formatLessonSelection(value, input.selectionStart ?? value.length, input.selectionEnd ?? value.length, format);
  flushSync(() => onChange(next.value));
  input.focus({ preventScroll: true });
  input.setSelectionRange(next.start, next.end);
}

export function lessonFormatShortcut(event: KeyboardEvent<TextInput>, value: string, onChange: (value: string) => void) {
  if (event.nativeEvent.isComposing || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
  const format = event.key.toLowerCase() === "b" ? "bold" : event.key.toLowerCase() === "i" ? "italic" : null;
  if (format) { event.preventDefault(); applyLessonFormat(event.currentTarget, value, onChange, format); }
}

export function LessonTextToolbar({ input, value, onChange, label }: { input: RefObject<TextInput | null>; value: string; onChange: (value: string) => void; label: string }) {
  const [customSize, setCustomSize] = useState(false);
  const [size, setSize] = useState("20");
  const sizeHint = useId();
  const validSize = isLessonFontSize(Number(size));
  const apply = (format: InlineFormat) => applyLessonFormat(input.current, value, onChange, format);
  return <div className={styles.toolbar} role="group" aria-label={`${label} 서식`}>
    <IconButton label="굵게" tooltip="굵게 (Ctrl/Cmd+B)" onMouseDown={event => event.preventDefault()} onClick={() => apply("bold")}><Bold size={17} aria-hidden="true" /></IconButton>
    <IconButton label="기울임" tooltip="기울임 (Ctrl/Cmd+I)" onMouseDown={event => event.preventDefault()} onClick={() => apply("italic")}><Italic size={17} aria-hidden="true" /></IconButton>
    <IconButton label="취소선" onMouseDown={event => event.preventDefault()} onClick={() => apply("strike")}><Strikethrough size={17} aria-hidden="true" /></IconButton>
    <IconButton label="인라인 코드" onMouseDown={event => event.preventDefault()} onClick={() => apply("code")}><Code size={17} aria-hidden="true" /></IconButton>
    <select aria-label={`${label} 글자 색상`} value="" onChange={event => apply(event.target.value as InlineFormat)}>
      <option value="" disabled>글자 색상</option>
      <option value="default">기본 색상</option>
      {lessonTextColors.map(color => <option key={color.value} value={color.value}>{color.label}</option>)}
    </select>
    <select aria-label={`${label} 글자 크기`} value="" onChange={event => {
      if (event.target.value === "custom") { setCustomSize(true); return; }
      setCustomSize(false); apply({ size: event.target.value === "default" ? null : Number(event.target.value) });
    }}>
      <option value="" disabled>글자 크기</option><option value="default">기본 크기</option>
      {[12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64, 72].map(value => <option key={value} value={value}>{value}px</option>)}
      <option value="custom">직접 입력…</option>
    </select>
    <IconButton label="서식 지우기" onMouseDown={event => event.preventDefault()} onClick={() => apply("clear")}><RemoveFormatting size={17} aria-hidden="true" /></IconButton>
    {customSize && <div className={styles.customSize}>
      <label>글자 크기<input autoFocus aria-label={`${label} 직접 글자 크기`} aria-describedby={sizeHint} aria-invalid={!validSize || undefined} type="number" min={LESSON_FONT_MIN} max={LESSON_FONT_MAX} step={1} value={size} onChange={event => setSize(event.target.value)} onKeyDown={event => {
        if (event.key === "Enter") { event.preventDefault(); if (validSize) { apply({ size: Number(size) }); setCustomSize(false); } }
        if (event.key === "Escape") { event.stopPropagation(); setCustomSize(false); input.current?.focus(); }
      }} /></label><span>px</span><button className="ghost-button" disabled={!validSize} type="button" onClick={() => { apply({ size: Number(size) }); setCustomSize(false); }}>적용</button>
      <small id={sizeHint}>{LESSON_FONT_MIN}~{LESSON_FONT_MAX} 사이의 정수를 입력하세요.</small>
    </div>}
  </div>;
}
