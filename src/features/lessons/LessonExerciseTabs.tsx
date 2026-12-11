import { useId, type ReactNode } from "react";
import { type LessonExercise } from "../../entities/lesson/exercises";
export { isLessonExercise, type LessonExercise } from "../../entities/lesson/exercises";
import styles from "./LessonExercises.module.css";

export const exerciseLabel = (block: LessonExercise, index: number) => block.tabTitle?.trim() || `${block.type === "code" ? "코딩" : "문제"} ${index + 1}`;
export function LessonExerciseTabs({ blocks, selectedId, onSelect, children, solved = [], keepMounted = true, omitSingleTab = false }: { blocks: LessonExercise[]; selectedId: string; onSelect: (id: string) => void; children: (block: LessonExercise) => ReactNode; solved?: string[]; keepMounted?: boolean; omitSingleTab?: boolean }) {
  const id = useId();
  const selected = blocks.some(block => block.id === selectedId) ? selectedId : blocks[0]?.id;
  if (omitSingleTab && blocks.length <= 1) return blocks[0] ? <div data-exercise-type={blocks[0].type} className={styles.singleExercise}>{children(blocks[0])}</div> : null;
  return <>
    <div aria-label="문제 선택" className={styles.tabs} role="tablist">
      {blocks.map((block, index) => <button title={exerciseLabel(block, index)} aria-controls={`${id}-panel-${block.id}`} aria-selected={block.id === selected} id={`${id}-tab-${block.id}`} key={block.id} role="tab" tabIndex={block.id === selected ? 0 : -1} type="button" onClick={() => onSelect(block.id)} onKeyDown={event => {
        const offset = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (!offset && event.key !== "Home" && event.key !== "End") return;
        event.preventDefault(); const next = blocks[event.key === "Home" ? 0 : event.key === "End" ? blocks.length - 1 : (index + offset + blocks.length) % blocks.length];
        onSelect(next.id); document.getElementById(`${id}-tab-${next.id}`)?.focus();
      }}>{exerciseLabel(block, index)}{solved.includes(block.id) && <span aria-label="정답"> 정답</span>}</button>)}
    </div>
    {(keepMounted ? blocks : blocks.filter(block => block.id === selected)).map(block => <div data-exercise-type={block.type} aria-labelledby={`${id}-tab-${block.id}`} hidden={block.id !== selected} id={`${id}-panel-${block.id}`} key={block.id} role="tabpanel" tabIndex={0}>{children(block)}</div>)}
  </>;
}
