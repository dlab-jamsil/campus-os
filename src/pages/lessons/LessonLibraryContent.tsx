import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, ExternalLink } from "lucide-react";
import type { Lesson, LessonCollection } from "../../entities/models";
import { unitRate, type LoadMyLearning, type MyLearningCollection, type MyLearningState } from "../../entities/lesson/my-learning";
import { agoLabel } from "../../features/lessons/learning-display";
import { EmptyLessonLibrary, type LessonLibraryLoadState } from "./LessonLibraryNotices";
import { useMyLearning } from "./useMyLearning";
import styles from "./LessonLibraryContent.module.css";

/** 학생 교안 목록. 관리자·강사 목록은 LessonLibraryIndex가 맡습니다. */
type LessonLibraryContentProps = {
  collections: LessonCollection[];
  visibleCollections: LessonCollection[];
  visibleLessons: Lesson[];
  query?: string;
  loadState: LessonLibraryLoadState;
  onLoadMyLearning?: LoadMyLearning;
  setLocation: (input: { collection?: string; chapter?: string; page?: string; external?: string }) => void;
};

const lessonsInCollection = (collection: LessonCollection, rows: Lesson[]) => collection.lessonIds
  .map((id) => rows.find((lesson) => lesson.id === id))
  .filter((lesson): lesson is Lesson => Boolean(lesson));

const groups: { state: MyLearningState; label: string }[] = [
  { state: "IN_PROGRESS", label: "진행 중" }, { state: "NOT_STARTED", label: "시작 전" }, { state: "DONE", label: "완료" },
];

type Row = { collection: LessonCollection; chapters: Lesson[]; learning?: MyLearningCollection };

export function LessonLibraryContent({ collections, visibleCollections, visibleLessons, query, loadState, onLoadMyLearning, setLocation }: LessonLibraryContentProps) {
  const learning = useMyLearning(onLoadMyLearning, collections);
  const [toggled, setToggled] = useState<Partial<Record<MyLearningState, boolean>>>({});
  const chapterIds = useMemo(() => new Set(collections.flatMap((collection) => collection.lessonIds)), [collections]);
  const normalizedQuery = (query ?? "").trim().toLowerCase();
  const standaloneExternal = visibleLessons.filter((lesson) => lesson.kind === "external" && !chapterIds.has(lesson.id) && `${lesson.title} ${lesson.summary}`.toLowerCase().includes(normalizedQuery));
  const rows: Row[] = visibleCollections.map((collection) => ({ collection, chapters: lessonsInCollection(collection, visibleLessons), learning: learning.data?.collections.find((item) => item.collectionId === collection.id) }))
    .filter(({ collection, chapters }) => !normalizedQuery || `${collection.title} ${collection.summary} ${chapters.map((lesson) => `${lesson.title} ${lesson.summary}`).join(" ")}`.toLowerCase().includes(normalizedQuery));
  if (loadState.error || loadState.isLoading) return null;
  if (rows.length === 0 && standaloneExternal.length === 0) return <EmptyLessonLibrary searching={Boolean(normalizedQuery)} student />;

  const resume = learning.data?.continue;
  const firstOpen = groups.find(({ state }) => rows.some((row) => (row.learning?.state ?? "NOT_STARTED") === state))?.state;
  const row = (item: Row) => {
    const { collection, chapters, learning: progress } = item;
    const pages = chapters.reduce((sum, chapter) => sum + (chapter.units?.length ?? 0), 0);
    const meta = !progress
      ? `${chapters.length}챕터 · ${pages}쪽${learning.error ? " · 진도 미확인" : ""}`
      : progress.state === "NOT_STARTED" ? `${progress.totalChapterCount}챕터 · ${progress.totalUnitCount}쪽`
      : progress.state === "DONE" ? `${progress.totalChapterCount}챕터 모두 완료 · 마지막 학습 ${agoLabel(progress.lastLearnedAt)}`
      : `${progress.completedChapterCount}/${progress.totalChapterCount}챕터 · 마지막 학습 ${agoLabel(progress.lastLearnedAt)}`;
    const rate = progress ? unitRate(progress.completedUnitCount, progress.totalUnitCount) : null;
    return <li key={collection.id}><button className={styles.row} type="button" onClick={() => setLocation({ collection: collection.id })}>
      <span className={styles.rowText}><strong>{collection.title}</strong><small>{meta}</small></span>
      {progress && progress.state !== "NOT_STARTED" && <progress aria-label={`${collection.title} 진행률`} max={Math.max(1, progress.totalUnitCount)} value={progress.completedUnitCount} />}
      {rate !== null && progress?.state !== "NOT_STARTED" && <span className={styles.rate}>{rate}%</span>}
      <ChevronRight className={styles.openIcon} size={18} aria-hidden="true" />
    </button></li>;
  };

  return (
    <div className={styles.studentLibrary}>
      {!normalizedQuery && resume && <section className={styles.resume} aria-labelledby="lesson-resume-title">
        <div>
          <span className={styles.eyebrow} id="lesson-resume-title">이어서 학습</span>
          <strong className={styles.resumeWhere}>{resume.collectionTitle} <span aria-hidden="true">›</span> {resume.chapterTitle} {resume.unitSequence}쪽</strong>
          <small>{resume.completedUnitCount}/{resume.totalUnitCount}쪽 · {unitRate(resume.completedUnitCount, resume.totalUnitCount)}% · 남은 {Math.max(0, resume.totalUnitCount - resume.completedUnitCount)}쪽</small>
        </div>
        <button className="primary-button" type="button" onClick={() => setLocation({ collection: resume.collectionId, chapter: resume.lessonId, page: resume.unitId })}>이어서 학습</button>
      </section>}
      {learning.loading && <p className={styles.progressNote} role="status">진도를 불러오는 중…</p>}
      {learning.error && <div className={styles.progressNote} role="alert"><span>{learning.error} 교안은 열 수 있습니다.</span><button className="ghost-button" type="button" onClick={learning.retry}>진도 다시 불러오기</button></div>}
      {learning.data ? groups.map(({ state, label }) => {
        const items = rows.filter((item) => (item.learning?.state ?? "NOT_STARTED") === state);
        if (!items.length) return null;
        const open = toggled[state] ?? (state === firstOpen || Boolean(normalizedQuery));
        const id = `lesson-group-${state.toLowerCase()}`;
        return <section className={styles.group} key={state} aria-labelledby={`${id}-label`}>
          <h3 className={styles.groupHead}>
            <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setToggled((current) => ({ ...current, [state]: !open }))}>
              <span id={`${id}-label`}>{label}</span><span className={styles.count}>{items.length}</span><span className={styles.toggleText}>{open ? "접기" : "펼치기"}</span><ChevronDown size={16} aria-hidden="true" />
            </button>
          </h3>
          {open && <ul className={styles.list} id={id}>{items.map(row)}</ul>}
        </section>;
      }) : rows.length > 0 && <section className={styles.group} aria-label="교안"><ul className={styles.list}>{rows.map(row)}</ul></section>}
      {standaloneExternal.length > 0 && <section className={styles.group} aria-labelledby="lesson-group-external-title">
        <h3 className={styles.groupHead} id="lesson-group-external-title"><span>외부 교안</span><span className={styles.count}>{standaloneExternal.length}</span></h3>
        <ul className={styles.list}>{standaloneExternal.map((lesson) => <li key={lesson.id}><button className={styles.row} onClick={() => setLocation({ external: lesson.id })} type="button">
          <span className={styles.rowText}><strong>{lesson.title}</strong><small>{lesson.summary || "외부 교안"}</small></span><ExternalLink className={styles.openIcon} size={18} aria-hidden="true" />
        </button></li>)}</ul>
      </section>}
    </div>
  );
}
