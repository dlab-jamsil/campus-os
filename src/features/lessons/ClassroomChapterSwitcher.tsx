import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { Lesson } from "../../entities/models";
import styles from "./ClassroomCurriculum.module.css";

const number = (index: number) => String(index + 1).padStart(2, "0");

/** 편집 목차 위쪽의 챕터 전환기. 목차에는 현재 챕터의 페이지만 보이고 다른 챕터는 여기서 고릅니다. */
export function ClassroomChapterSwitcher({ chapters, currentId, busy, handle, onGo, onAddPage }: {
  chapters: Lesson[];
  currentId: string;
  busy: boolean;
  /** 현재 챕터 이동·이름 편집 손잡이 */
  handle: ReactNode;
  onGo: (chapterId: string) => void;
  onAddPage?: () => void;
}) {
  const index = chapters.findIndex((chapter) => chapter.id === currentId);
  const current = chapters[index];
  if (!current) return null;
  const before = chapters[index - 1];
  const after = chapters[index + 1];
  const pages = current.units?.length ?? 0;
  return (
    <div className={styles.switcher} role="group" aria-label="챕터 전환">
      <div className={styles.switcherRow}>
        {handle}
        <select aria-label="편집할 챕터" value={current.id} disabled={busy} onChange={(event) => onGo(event.target.value)}>
          {chapters.map((chapter, position) => <option key={chapter.id} value={chapter.id}>{number(position)} {chapter.title}</option>)}
        </select>
        {onAddPage && <button className={styles.chapterAdd} type="button" aria-label={current.title + "에 페이지 추가"} title="페이지 추가" disabled={busy} onClick={onAddPage}><Plus size={15} /></button>}
      </div>
      <div className={styles.switcherNav}>
        <button type="button" disabled={!before || busy} aria-label={before ? `이전 챕터 ${number(index - 1)} ${before.title}` : "이전 챕터 없음"} onClick={() => before && onGo(before.id)}><ChevronLeft size={15} aria-hidden="true" />{before ? `${index}장` : "처음"}</button>
        <span>{index + 1}/{chapters.length}장 · {pages}쪽</span>
        <button type="button" disabled={!after || busy} aria-label={after ? `다음 챕터 ${number(index + 1)} ${after.title}` : "다음 챕터 없음"} onClick={() => after && onGo(after.id)}>{after ? `${index + 2}장` : "마지막"}<ChevronRight size={15} aria-hidden="true" /></button>
      </div>
    </div>
  );
}
