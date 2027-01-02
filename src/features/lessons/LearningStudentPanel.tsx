import { LearningEvidence } from "./LearningEvidence";
import type { ObjectiveItem } from "../../entities/objective/model/objective";
import { useContext, useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Lesson } from "../../entities/models";
import type { LessonLearningPage, LessonLearningOverview } from "../../entities/lesson/learning";
import type { LearningChapterSummary, LearningStalledAt } from "../../entities/lesson/learning-summary";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { LessonLearningContext } from "./lesson-learning-context";
import { LearningAnswerReview } from "./LearningAnswerReview";
import { agoLabel, chapterNumber, percent } from "./learning-display";
import styles from "./LearningStudentPanel.module.css";

export type LearningPanelTarget = { studentId: string; name: string; className: string; progressRate?: number; lastLearnedAt?: string | null; stalledAt?: LearningStalledAt | null; chapterId?: string; answerId?: string };
type ChapterState = "완료" | "진행 중" | "미시작";
type Bundle = { state: ChapterState; from: number; to: number; title: string; completed: number; total: number };

function bundles(chapters: LearningChapterSummary[], pages: LessonLearningPage[]): Bundle[] {
  const result: Bundle[] = [];
  chapters.forEach((chapter, index) => {
    const rows = pages.filter(page => page.progress.lessonId === chapter.chapterId);
    if (!rows.length) return;
    const completed = rows.filter(page => page.progress.completedAt).length;
    const started = rows.some(page => page.progress.visitedAt || page.progress.attemptCount || page.answers.length);
    const state: ChapterState = completed === rows.length ? "완료" : completed || started ? "진행 중" : "미시작";
    const last = result[result.length - 1];
    if (last && last.state === state && state !== "진행 중" && last.to === index - 1) Object.assign(last, { to: index, completed: last.completed + completed, total: last.total + rows.length });
    else result.push({ state, from: index, to: index, title: chapter.title, completed, total: rows.length });
  });
  return result;
}
const tone = { "완료": "done", "진행 중": "progress", "미시작": "neutral" } as const;

export function LearningStudentPanel({ items, collectionId, target, chapters, lessons, revision, sheet, onClose, onOpenPage, onReviewed }: {
  items: ObjectiveItem[] | null; collectionId: string; target: LearningPanelTarget; chapters: LearningChapterSummary[]; lessons: Lesson[]; revision: number; sheet: boolean;
  onClose: () => void; onOpenPage: (lessonId: string, unitId: string, studentId: string) => void; onReviewed: () => void;
}) {
  const { access } = useContext(LessonLearningContext);
  const panel = useRef<HTMLElement>(null); const heading = useRef<HTMLHeadingElement>(null);
  const [detail, setDetail] = useState<{ studentId: string; data: LessonLearningOverview } | null>(null); const [error, setError] = useState(""); const [retry, setRetry] = useState(0);
  const [open, setOpen] = useState<Set<string>>(() => new Set(target.chapterId ? [target.chapterId] : []));
  const [selected, select] = useState<string>();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  useUnsavedChanges(Object.keys(drafts).length > 0);
  useEffect(() => { select(undefined); setOpen(new Set(target.chapterId ? [target.chapterId] : [])); setDrafts({}); heading.current?.focus({ preventScroll: true }); panel.current?.scrollIntoView({ block: "nearest" }); }, [target.studentId, target.chapterId, target.answerId]);
  useEffect(() => {
    const controller = new AbortController(); setError("");
    if (!access) { setError("학습 현황 서버에 연결하지 못했습니다."); return; }
    void access.studentDetail(collectionId, target.studentId, controller.signal)
      .then(data => { if (!controller.signal.aborted) setDetail({ studentId: target.studentId, data }); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "학생 학습 기록을 불러오지 못했습니다."); });
    return () => controller.abort();
  }, [access, collectionId, target.studentId, revision, retry]);
  const loaded = detail?.studentId === target.studentId;
  const pages = loaded ? detail.data.pages.filter(page => page.progress.studentId === target.studentId) : [];
  useEffect(() => {
    if (!loaded || !target.answerId) return;
    const answer = panel.current?.querySelector<HTMLElement>(`[data-answer-id="${CSS.escape(target.answerId)}"]`);
    answer?.scrollIntoView({ block: "nearest" }); answer?.focus({ preventScroll: true });
  }, [loaded, target.answerId]);
  const completed = pages.filter(page => page.progress.completedAt).length;
  const rate = target.progressRate ?? (pages.length ? completed / pages.length : 0);
  const latest = pages.filter(page => page.progress.visitedAt).sort((a, b) => (b.progress.visitedAt ?? "").localeCompare(a.progress.visitedAt ?? ""))[0];
  const lastLearnedAt = target.lastLearnedAt !== undefined ? target.lastLearnedAt : latest?.progress.visitedAt ?? null;
  const stop = target.stalledAt ? { chapterId: target.stalledAt.chapterId, unitId: target.stalledAt.unitId, label: `${target.stalledAt.chapterTitle} › ${target.stalledAt.unitTitle}에서 멈춤` }
    : latest ? { chapterId: latest.progress.lessonId, unitId: latest.progress.unitId, label: `마지막 학습: ${latest.progress.chapterTitle} › ${latest.progress.pageTitle}` } : null;
  const answerChapters = chapters.flatMap((chapter, index) => { const rows = pages.filter(page => page.progress.lessonId === chapter.chapterId && page.answers.length); return rows.length ? [{ chapter, index, rows }] : []; });
  const toggle = (id: string) => setOpen(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const keydown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") { event.stopPropagation(); onClose(); return; }
    if (!sheet || event.key !== "Tab" || !panel.current) return;
    const focusable = [...panel.current.querySelectorAll<HTMLElement>("button:not([disabled]), textarea:not([disabled]), [tabindex='-1'][data-focus-start]")];
    const first = focusable[0]; const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };
  return <>
    {sheet && <div className={styles.backdrop} aria-hidden="true" onClick={onClose} />}
    <aside ref={panel} className={styles.panel} data-sheet={sheet || undefined} role={sheet ? "dialog" : "region"} aria-modal={sheet || undefined} aria-labelledby="learning-student-title" onKeyDown={keydown}>
      <header className={styles.header}>
        <div><h3 id="learning-student-title" ref={heading} tabIndex={-1} data-focus-start>{target.name}</h3><p>{target.className} · {percent(rate)}% · 마지막 학습 {agoLabel(lastLearnedAt)}</p></div>
        <button className="ghost-button" type="button" onClick={onClose}>닫기</button>
      </header>
      {error ? <div className={styles.message} role="alert">{error}<button className="ghost-button" type="button" onClick={() => setRetry(value => value + 1)}>다시 불러오기</button></div>
        : !loaded ? <p className={styles.message} role="status">학생 학습 기록을 불러오고 있습니다.</p>
        : <>
          {stop && <div className={styles.stop} data-stalled={Boolean(target.stalledAt) || undefined}><span>{stop.label}</span><button type="button" className={styles.link} onClick={() => onOpenPage(stop.chapterId, stop.unitId, target.studentId)}>그 페이지 보기</button></div>}
          <LearningEvidence items={items} pages={pages} onSelect={(page, id) => {
            const { lessonId, unitId } = page.progress;
            if (!id) return onOpenPage(lessonId, unitId, target.studentId);
            setOpen(current => new Set(current).add(lessonId));
            select(id);
            requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>(`[data-answer-id="${CSS.escape(id)}"]`)?.focus());
          }} />
          <section aria-label="챕터 진도"><h4 className={styles.subhead}>챕터 진도</h4>
            {pages.length === 0 ? <p className={styles.message}>학습 대상 페이지가 없습니다.</p> : <ul className={styles.bundles}>{bundles(chapters, pages).map(bundle => <li key={bundle.from}>
              <span className={styles.badge} data-tone={tone[bundle.state]}>{bundle.state}</span>
              <span className={styles.bundleName}>{bundle.from === bundle.to ? `${chapterNumber(bundle.from + 1)} ${bundle.title}` : `${chapterNumber(bundle.from + 1)}–${chapterNumber(bundle.to + 1)} 챕터`}</span>
              <span className={styles.bundleCount}>{bundle.completed}/{bundle.total}쪽</span>
            </li>)}</ul>}
          </section>
          <section aria-label="챕터별 답안"><h4 className={styles.subhead}>챕터별 답안</h4>
            {answerChapters.length === 0 ? <p className={styles.message}>제출한 문제 답안이 없습니다. 코드 작성 내용은 페이지에서 확인할 수 있습니다.</p> : <ul className={styles.answerChapters}>{answerChapters.map(({ chapter, index, rows }) => {
              const answers = rows.flatMap(row => row.answers); const pending = answers.filter(answer => answer.status === "PENDING").length; const expanded = open.has(chapter.chapterId);
              return <li key={chapter.chapterId}>
                <button type="button" className={styles.disclosure} aria-expanded={expanded} onClick={() => toggle(chapter.chapterId)}><span>{chapterNumber(index + 1)} {chapter.title}</span><small>답안 {answers.length}개{pending ? ` · 검토 대기 ${pending}` : ""}</small></button>
                {expanded && rows.map(page => <div className={styles.page} key={page.progress.unitId}>
                  <div className={styles.pageHead}><strong>{page.progress.pageTitle}</strong><button type="button" className={styles.link} onClick={() => onOpenPage(page.progress.lessonId, page.progress.unitId, target.studentId)}>페이지·코드 열기</button></div>
                  {page.answers.map(answer => <LearningAnswerReview key={`${answer.id}:${answer.version}`} focused={answer.id === (selected ?? target.answerId)} answer={answer}
                    prompt={lessons.find(lesson => lesson.id === page.progress.lessonId)?.units?.find(unit => unit.id === page.progress.unitId)?.blocks.find(block => block.id === answer.blockId)}
                    feedback={drafts[answer.id] ?? answer.feedback} onFeedback={value => setDrafts(current => ({ ...current, [answer.id]: value }))}
                    onReview={async (approved, feedback) => {
                      if (!access) throw new Error("서버 연결이 필요합니다.");
                      await access.review({ collectionId, answerId: answer.id, version: answer.version, approved, feedback });
                      setDrafts(current => { const next = { ...current }; delete next[answer.id]; return next; });
                      onReviewed();
                    }} />)}
                </div>)}
              </li>;
            })}</ul>}
          </section>
        </>}
    </aside>
  </>;
}
