import styles from "./LessonManagementShell.module.css";
import type { CollectionLinks } from "./useCollectionLinks";
import { Link } from "react-router-dom";
import type { CourseDefinition, LessonCollection } from "../../entities/models";
import type { CollectionCourseLink, CourseLessonLinkInput, CourseLessonLinks, LessonLinkClass, LessonLinkOverviewItem } from "../../entities/course/model/lesson-links";

export type LessonCourseLinkAccess = {
  courses: CourseDefinition[];
  collections: LessonCollection[];
  catalogState: { isLoading: boolean; error: Error | null; retry: () => void };
  collectionState: { isLoading: boolean; error: Error | null; retry: () => void };
  canEdit: boolean;
  byCourse: Record<string, CourseLessonLinks>;
  classes: LessonLinkClass[];
  classesLoading: boolean;
  classesError: Error | null;
  retryClasses: () => void;
  load: (courseId: string, signal?: AbortSignal) => Promise<CourseLessonLinks>;
  loadOverview: (signal?: AbortSignal) => Promise<LessonLinkOverviewItem[]>;
  loadCollectionLinks: (collectionId: string, signal?: AbortSignal) => Promise<CollectionCourseLink[]>;
  save: (courseId: string, links: CourseLessonLinkInput[]) => Promise<CourseLessonLinks>;
  open: (courseId: string, classId: string, collectionId: string, opened: boolean) => Promise<CourseLessonLinks>;
};

export function LessonCourseLinks({ collection, links }: { collection: LessonCollection; links: CollectionLinks }) {
  const names = links.linked.slice(0, 3).map(item => item.courseName).join(" · ");
  return <section className={styles.check} aria-label="연결된 과정"><div>
    {links.loading ? <p role="status">연결된 과정을 불러오는 중…</p> : links.error ? <div role="alert">{links.error}<button className="ghost-button" onClick={links.retry}>다시 확인</button></div> : <><strong>{links.linked.length ? `연결된 과정 ${links.linked.length}개` : "아직 연결된 과정이 없습니다"}</strong>{names && <p>{names}{links.linked.length > 3 && ` 외 ${links.linked.length - 3}개`}</p>}</>}
    </div><Link className="ghost-button" to={`/lessons?view=links&focus=${collection.id}${links.linked.length ? `&course=${links.linked[0].courseId}` : ""}`}>{links.linked.length || links.loading || links.error ? "교안 연결에서 관리" : "과정에 연결하기"}</Link></section>;
}
