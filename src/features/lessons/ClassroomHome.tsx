import type { ProgressSummary } from "../../entities/lesson/progress-summary";
import { ArrowRight, ChevronLeft } from "lucide-react";
import type { Lesson, LessonCollection } from "../../entities/models";
import { LessonChapterList } from "./LessonChapterList";
import styles from "./ClassroomHome.module.css";

export type ClassroomHomeProps = {
  collection: LessonCollection;
  chapters: Lesson[];
  progress: ProgressSummary;
  student: boolean;
  onOpen: (chapter: Lesson, page?: string) => void;
  onResume: () => void;
  onLibrary: () => void;
  onMyClasses?: () => void;
  /** 교안 편집 권한이 없는 교직원의 평가지표 읽기 전용 진입점. 학생에게는 넘기지 않습니다. */
  onObjectives?: () => void;
};
export function ClassroomHome({ collection, chapters, progress, student, onOpen, onResume, onLibrary, onMyClasses, onObjectives }: ClassroomHomeProps) {
  const pageCount = chapters.reduce((total, chapter) => total + (chapter.units?.length ?? 0), 0);
  const completed = chapters.reduce((total, chapter) => total + (progress[chapter.id]?.units.filter(unit => unit.completedAt).length ?? 0), 0);
  const scores = chapters.flatMap(chapter => progress[chapter.id]?.units ?? []).filter(unit => unit.graded && unit.score != null).map(unit => unit.score!);
  return <div className={styles.home}>
    <header className={styles.cover}>
      {!student && <button className={styles.back} type="button" onClick={onLibrary}><ChevronLeft size={16} aria-hidden="true"/>교안 목록</button>}
      <div className={styles.coverText}><h1>{collection.title}</h1>{collection.summary && <p>{collection.summary}</p>}
        <div className={styles.facts}><span>{chapters.length}개 챕터</span><span>{pageCount}페이지</span>{student && completed > 0 && <span>{completed}페이지 완료</span>}{student && scores.length > 0 && <span>평균 {Math.round(scores.reduce((sum,score)=>sum+score,0)/scores.length)}점 · 성적 반영 {scores.length}페이지</span>}</div>
        <div className={styles.coverActions}>{chapters.length > 0 && <button className={styles.primary} type="button" onClick={onResume}>{student && completed > 0 ? "이어서 학습" : "강의 시작"}<ArrowRight size={17} aria-hidden="true" /></button>}
        {student && onMyClasses && <button className={styles.manage} type="button" onClick={onMyClasses}>내 수업</button>}
        {!student && onObjectives && <button className={styles.manage} type="button" onClick={onObjectives}>평가지표 보기</button>}
        </div>
      </div>
    </header>
    <div className={styles.contents} id="book-contents">
      <LessonChapterList chapters={chapters} progress={progress} onOpen={onOpen}/>
    </div>
  </div>;
}
