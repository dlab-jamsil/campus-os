import type { ProgressSummary } from "../../../entities/lesson/progress-summary";
import { useMemo } from "react";
import type { Lesson, LessonCollection } from "../../../entities/models";
import { findLessonContinuation, type LessonContinuation } from "../../../entities/lesson/lesson-continuation";
import { LoadingSkeleton } from "../../../shared/ui/LoadingSkeleton";
import styles from "./StudentLearningPanel.module.css";

const actionLabels = { NOT_STARTED: "학습 시작", IN_PROGRESS: "이어서 학습", DONE: "다시 보기" } as const;

type Props = {
  contexts?: Record<string, string>;
  lessons: Lesson[]; collections: LessonCollection[]; isLoading: boolean; error: string;
  onRetry: () => void; progress: ProgressSummary;
  onOpen: (search: string) => void;
};

export function StudentLearningPanel({ contexts, lessons, collections, isLoading, error, onRetry, progress, onOpen }: Props) {
  const visibleLessons = useMemo(() => lessons.filter(lesson => lesson.visibility === "학생 공개"), [lessons]);
  const external = visibleLessons.filter(lesson => lesson.kind === "external");
  const { items, lookupError } = useMemo(() => {
    if (isLoading || error) return { items: [], lookupError: "" };
    try {
      const items = collections.map(collection => findLessonContinuation(collection, visibleLessons, progress));
      return { items: items.filter((item): item is LessonContinuation => item !== null), lookupError: "" };
    } catch (cause) {
      return { items: [], lookupError: cause instanceof Error ? cause.message : "학습 진도를 불러오지 못했습니다." };
    }
  }, [collections, visibleLessons, progress, isLoading, error]);
  return <section className={styles.panel} aria-labelledby="continue-learning-title">
    <h2 id="continue-learning-title">내 교안</h2>
    {isLoading ? <LoadingSkeleton label="저장된 학습 진도를 불러오는 중" rows={2} /> : error || lookupError ? <div role="alert" className={styles.state}><span>{error || lookupError}</span><button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button></div> : <>
      {items.length === 0 && external.length === 0 && <p className={styles.empty}>아직 공개된 교안이 없습니다. 선생님에게 수업 자료를 확인해 주세요.</p>}
      <div className={styles.list}>{items.map((item) => <article key={item.id} className={styles.row}>
        <div><h3>{item.title}</h3>{contexts?.[item.id] && <p className={styles.context}>{contexts[item.id]}</p>}<p>{item.chapterTitle} · {item.pageTitle}</p>{item.state === "DONE" && <span>모든 페이지 학습 완료</span>}</div>
        <button className={item.state === "DONE" ? "ghost-button" : "primary-button"} onClick={() => onOpen(item.search)} type="button">{actionLabels[item.state]}</button>
      </article>)}</div>
      {external.map((lesson) => <article key={lesson.id} className={styles.row}><div><h3>{lesson.title}</h3><p>외부 수업 자료</p></div><button className="ghost-button" onClick={() => onOpen(`?lesson=${encodeURIComponent(lesson.id)}`)} type="button">자료 열기</button></article>)}
    </>}
  </section>;
}
