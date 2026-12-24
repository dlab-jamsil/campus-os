import { ChevronLeft } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import type { Lesson, LessonCollection } from "../../entities/models";
import type { LessonObjectiveAccess } from "./lesson-objective-draft";
import { LessonObjectives } from "./LessonObjectives";
import styles from "./ClassroomObjectives.module.css";

export type { LessonObjectiveAccess };

const noop = () => undefined;

/** 교안 편집 권한이 없는 교직원용 평가지표 보기(조회만 요청). 강의 홈의 `평가지표 보기`로 열고 `강의 홈으로`로 돌아갑니다. */
export function ClassroomObjectives({ access, collection, chapters, onNotify }: {
  access: LessonObjectiveAccess; collection: LessonCollection; chapters: Lesson[]; onNotify: (message: string) => void;
}) {
  const [params, setParams] = useSearchParams();
  const back = () => { const next = new URLSearchParams(params); next.delete("tab"); setParams(next); };
  return <div className={styles.page}>
    <button className={styles.back} type="button" onClick={back}><ChevronLeft size={16} aria-hidden="true" />강의 홈으로</button>
    <h1>{collection.title}</h1>
    <LessonObjectives access={access} collectionId={collection.id} chapters={chapters} onDirtyChange={noop} onNotify={onNotify} onError={onNotify} />
  </div>;
}
