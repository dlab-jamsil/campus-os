import { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { StudyContext, regularClasses, slotLabel } from "../../entities/StudyLinks";
import type { CourseLessonLinks } from "../../entities/course/model/lesson-links";
import type { CourseDefinition } from "../../entities/models";
import type { CurriculumNodeId } from "../../entities/curriculum/models";
import styles from "./CourseResources.module.css";

export type CourseTools = {
  mapping: { data: { nodeId: CurriculumNodeId; courseIds: string[] }[] | null; isLoading: boolean; error: Error | null; retry: () => void };
  lessons: { canEdit: boolean; load: (courseId: string, signal?: AbortSignal) => Promise<CourseLessonLinks> };
  canCreate: boolean; canReadSchedule: boolean; scheduleLoading: boolean; scheduleError: Error | null;
};

function LessonRows({ id, load }: { id: string; load: CourseTools["lessons"]["load"] }) {
  const [result, setResult] = useState<CourseLessonLinks>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    load(id, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult(data);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [id, load, attempt]);
  if (failed) return <button type="button" className="ghost-button" onClick={() => retry(attempt + 1)}>교안 다시 불러오기</button>;
  if (!result) return <p role="status">교안 확인 중…</p>;
  if (!result.links.length) return <p>연결된 교안이 없습니다.</p>;
  return <ul>{result.links.map(item => <li key={item.collectionId}>
    <span><strong>{item.title}</strong>{item.published ? item.chapterCount + "개 챕터" : "미게시"}</span>
    <Link className="ghost-button" to={`/lessons?collection=${item.collectionId}`}>교안 보기</Link>
  </li>)}</ul>;
}

export function CourseResources({ tools, ids, courses, lessons, unpublished, onConnect, onCreate }: {
  tools: CourseTools; ids: string[]; courses: CourseDefinition[]; lessons: boolean; unpublished: boolean;
  onConnect?: () => void; onCreate?: () => void;
}) {
  const { sessions, open } = useContext(StudyContext);
  const classes = regularClasses(sessions);
  return <div className={styles.resources}>
    {unpublished && <p>초안의 연결을 보고 있습니다. 수업과 교안 변경은 보드 게시와 별도로 적용됩니다.</p>}
    {!ids.length && <p>아직 연결된 수업 과정이 없습니다.</p>}
    {ids.map(id => {
      const course = courses.find(item => item.id === id);
      const rows = classes.filter(item => item.courseId === id);
      return <section key={id}>
        <header><strong>{course?.name ?? "연결된 과정"}</strong>
          {lessons && tools.lessons.canEdit && <Link className="ghost-button" to={`/lessons?view=links&course=${id}`}><Plus size={16} aria-hidden="true" />교안 연결</Link>}
          {!lessons && tools.canCreate && course?.status === "운영 중" && <Link className="ghost-button" to={`/schedule?newCourse=${id}`}><Plus size={16} aria-hidden="true" />수업 추가</Link>}
        </header>
        {lessons ? <LessonRows id={id} load={tools.lessons.load} /> :
          !tools.canReadSchedule ? <p>시간표 조회 권한이 없습니다.</p> :
          tools.scheduleError ? <p role="alert">시간표를 불러오지 못했습니다.</p> :
          tools.scheduleLoading ? <p role="status">수업 확인 중…</p> :
          !rows.length ? <p>기본 학기에 표시할 정규 수업이 없습니다.</p> :
          <ul>{rows.map(session => <li key={session.classId}>
            <span><strong>{session.className}</strong>{[slotLabel(session), session.room, session.instructor?.name].filter(Boolean).join(" · ")}</span>
            <button type="button" className="ghost-button" onClick={() => open?.({ session })}>수업 상세</button>
          </li>)}</ul>}
      </section>;
    })}
    {onConnect && <footer><button type="button" className="ghost-button" onClick={onConnect}>{ids.length ? "연결 변경" : "기존 과정 연결"}</button>
      {!ids.length && onCreate && <button type="button" className="primary-button" onClick={onCreate}>수업 설정 시작</button>}
    </footer>}
  </div>;
}
