import type { Lesson, LessonCollection } from "../../entities/models";
import type { LessonObjectiveAccess } from "./lesson-objective-draft";

export type { LessonObjectiveAccess };
import { LessonObjectives } from "./LessonObjectives";
import styles from "./ClassroomObjectives.module.css";

const noop = () => undefined;

/** 교안 편집 권한이 없는 교직원용 평가지표 보기(조회만 요청). 강의 홈의 `평가지표 보기`로 엽니다. 강의실 상단의 `강의 홈`으로 돌아갑니다. 저장 권한이 없으면 LessonObjectives가 읽기 전용으로 그립니다. */
export function ClassroomObjectives({ access, collection, chapters, onNotify }: {
  access: LessonObjectiveAccess; collection: LessonCollection; chapters: Lesson[]; onNotify: (message: string) => void;
}) {
  return <div className={styles.page}>
    <h1>{collection.title}</h1>
    <LessonObjectives access={access} collectionId={collection.id} chapters={chapters} onDirtyChange={noop} onNotify={onNotify} onError={onNotify} />
  </div>;
}
