import type { KeyboardEvent } from "react";
import styles from "./LessonEditModeSwitch.module.css";

export type LessonEditMode = "document" | "blocks" | "markdown";
const modes = [
  { value: "document", label: "문서", name: "문서 편집" },
  { value: "blocks", label: "일반", name: "일반 편집" },
  { value: "markdown", label: "MD", name: "Markdown 편집" },
] as const;
export const lessonEditPanelId = "lesson-edit-mode-panel";
export const lessonEditTabId = (mode: LessonEditMode) => `lesson-edit-mode-${mode}-tab`;

/** 같은 본문을 다른 방식으로 편집하는 영역 안 모드 전환이라 페이지 탭이 아닌 세그먼트 모양을 쓴다. */
export function LessonEditModeSwitch({ value, onChange }: { value: LessonEditMode; onChange: (next: LessonEditMode) => void }) {
  const move = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = modes.findIndex(mode => mode.value === value);
    const last = modes.length - 1;
    const next = { Home: 0, End: last, ArrowLeft: index === 0 ? last : index - 1, ArrowRight: index === last ? 0 : index + 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onChange(modes[next].value);
    requestAnimationFrame(() => document.getElementById(lessonEditTabId(modes[next].value))?.focus());
  };
  return <div aria-label="교안 편집 방식" className={styles.root} role="tablist">
    {modes.map(mode => <button key={mode.value} id={lessonEditTabId(mode.value)} type="button" role="tab" aria-label={mode.name}
      aria-controls={lessonEditPanelId} aria-selected={value === mode.value} tabIndex={value === mode.value ? 0 : -1}
      onClick={() => onChange(mode.value)} onKeyDown={move}>{mode.label}</button>)}
  </div>;
}
