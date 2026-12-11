import { useEffect, useId, useRef, useState } from "react";
import { Plus } from "lucide-react";
import styles from "./LessonExerciseAdd.module.css";

export type LessonExerciseKind = "choice" | "short" | "essay" | "pad" | "code" | "follow";
const choices = [["choice", "객관식 추가"], ["short", "단답형 추가"], ["essay", "서술형 추가"], ["pad", "자유 연습장 추가"], ["code", "코드 실습 추가"], ["follow", "프로젝트 따라 만들기"]] as const;

export function LessonExerciseAdd({ onAdd, kind }: { kind?: string; onAdd: (kind: LessonExerciseKind) => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    first.current?.focus();
    const closeOutside = (event: PointerEvent) => { if (!wrapper.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);
  return <div className={styles.wrapper} ref={wrapper} onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key === "Escape" && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); trigger.current?.focus(); }
  }}>
    <button className="ghost-button" ref={trigger} type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(current => !current)}><Plus size={16} aria-hidden="true" />문제 추가</button>
    {open && <div className={styles.choices} id={id} role="group" aria-label="새 문제와 실습 추가">
      {choices.filter(([item]) => kind === "code" ? item === "code" || item === "follow" : kind === "quiz" ? item === "choice" || item === "short" : true).map(([kind, label], index) => <button className="ghost-button" ref={index === 0 ? first : undefined} type="button" key={kind} onClick={() => { setOpen(false); onAdd(kind); }}>{label}</button>)}
    </div>}
  </div>;
}
