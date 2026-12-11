import { useEffect, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import type { Lesson, LessonUnit } from "../../entities/models";
import type { LearningChapterSummary } from "../../entities/lesson/learning-summary";
import { countsTowardsGrade, lessonTypeLabels, pageSettings } from "../../entities/lesson/page-settings";
import { percent } from "./learning-display";
import styles from "./ManagedChapterList.module.css";

type MenuProps = { chapter: Lesson; index: number; count: number; busy: boolean; onRename: () => void; onMove: (chapter: Lesson, direction: -1 | 1) => Promise<void>; onDelete?: (chapter: Lesson) => Promise<void> };
function ChapterMenu({ chapter, index, count, busy, onRename, onMove, onDelete }: MenuProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) menu.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus(); }, [open]);
  const close = () => { setOpen(false); trigger.current?.focus(); };
  return <div className={styles.menuAnchor} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <button ref={trigger} className={styles.more} type="button" aria-label={`${chapter.title} 더보기`} aria-haspopup="menu" aria-expanded={open} disabled={busy}
      onClick={() => setOpen(value => !value)} onKeyDown={event => { if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); setOpen(true); } }}><MoreHorizontal size={18} aria-hidden="true" /></button>
    {open && <div ref={menu} className={styles.menu} role="menu" aria-label={`${chapter.title} 작업`} onKeyDown={event => {
      if (event.key === "Escape") { event.preventDefault(); close(); }
      const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const target = event.key === "ArrowDown" ? (current + 1) % buttons.length : event.key === "ArrowUp" ? (current + buttons.length - 1) % buttons.length : event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : -1;
      if (target >= 0) { event.preventDefault(); buttons[target]?.focus(); }
    }}>
      <button role="menuitem" type="button" onClick={() => { close(); onRename(); }}>제목 바꾸기</button>
      <button role="menuitem" type="button" disabled={index === 0} onClick={() => { close(); void onMove(chapter, -1); }}>위로 옮기기</button>
      <button role="menuitem" type="button" disabled={index === count - 1} onClick={() => { close(); void onMove(chapter, 1); }}>아래로 옮기기</button>
      {onDelete && <button role="menuitem" type="button" onClick={() => { close(); void onDelete(chapter); }}>삭제</button>}
    </div>}
  </div>;
}

const isPractice = (unit: LessonUnit) => ["practice", "code"].includes(pageSettings(unit).lessonType);
const isQuiz = (unit: LessonUnit) => pageSettings(unit).lessonType === "quiz";
/** `14쪽 · 실습 6 · 문제 3`. 0인 항목은 뺍니다. 실습·문제 기준은 서버 학습 현황 요약(practice·code / quiz)과 같습니다. */
export function chapterComposition(chapter: Lesson) {
  const units = chapter.units ?? [];
  const practice = units.filter(isPractice).length; const quiz = units.filter(isQuiz).length;
  return [`${units.length}쪽`, practice ? `실습 ${practice}` : "", quiz ? `문제 ${quiz}` : ""].filter(Boolean).join(" · ");
}
/** 펼친 페이지의 유형·채점·첨부 표시. 채점은 성적에 반영되는 코드 실습·퀴즈만 붙입니다. */
function pageTags(unit: LessonUnit) {
  const settings = pageSettings(unit);
  const graded = ["code", "quiz"].includes(settings.lessonType) && countsTowardsGrade(unit);
  return [graded ? `${lessonTypeLabels[settings.lessonType]} · 채점` : lessonTypeLabels[settings.lessonType], unit.resources.length ? `첨부 ${unit.resources.length}` : ""].filter(Boolean);
}

type RowProps = Omit<MenuProps, "onRename"> & {
  pages: LessonUnit[]; open: boolean; selected: boolean; stat?: LearningChapterSummary; hasLearners: boolean;
  onToggle: () => void; onSelect: (checked: boolean) => void; onOpen: (chapter: Lesson, page?: string) => void; onRename: () => void;
};
export function ManagedChapterRow({ chapter, index, count, busy, pages, open, selected, stat, hasLearners, onToggle, onSelect, onOpen, onRename, onMove, onDelete }: RowProps) {
  const draft = chapter.visibility !== "학생 공개";
  const done = draft ? <span className={styles.muted}>학생에게 안 보임</span>
    : !stat || !hasLearners ? <span className={styles.muted} aria-label="학생 완료 기록 없음">—</span>
    : <><span className={styles.bar} aria-hidden="true"><i style={{ width: `${percent(stat.completionRate)}%` }} /></span><span>{percent(stat.completionRate)}%</span></>;
  const review = stat?.pendingReviewCount ? <strong aria-label={`검토 대기 ${stat.pendingReviewCount}개`}>{stat.pendingReviewCount}</strong> : <span className={styles.muted} aria-label="검토 대기 없음">—</span>;
  return <li className={styles.row} data-selected={selected} data-open={open}>
    <input type="checkbox" aria-label={`${chapter.title} 선택`} checked={selected} disabled={busy} onChange={event => onSelect(event.target.checked)} />
    <span className={styles.number}>{String(index + 1).padStart(2, "0")}</span>
    <div className={styles.name}><button className={styles.title} aria-label={`${chapter.title} 챕터 열기`} onClick={() => onOpen(chapter)} type="button">{chapter.title}</button>{draft && <span className={styles.badge}>초안</span>}</div>
    <div className={styles.metrics}>
      <button type="button" className={styles.pages} aria-label={`${chapter.title} 페이지 목차`} aria-expanded={open} onClick={onToggle}>{chapterComposition(chapter)}</button>
      <span className={styles.done} data-label="완료">{done}{!draft && stat?.inProgressStudentCount != null && stat.completedStudentCount != null && <small>진행 중 {stat.inProgressStudentCount}명 · 완료 {stat.completedStudentCount}명</small>}</span>
      <span className={styles.review} data-label="검토" data-empty={!stat?.pendingReviewCount}>{review}</span>
    </div>
    <ChapterMenu chapter={chapter} index={index} count={count} busy={busy} onMove={onMove} onDelete={onDelete} onRename={onRename} />
    {open && <ol className={styles.pageList}>{pages.map(unit => <li key={unit.id ?? unit.sequence}>
      <button type="button" onClick={() => onOpen(chapter, unit.id)}>{unit.sequence}. {unit.title}</button>
      <span className={styles.tags}>{pageTags(unit).map(tag => <span key={tag}>{tag}</span>)}</span>
    </li>)}</ol>}
  </li>;
}
