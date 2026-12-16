export type CourseLessonLink = {
  collectionId: string;
  title: string;
  published: boolean; allStudents?: boolean;
  sequence: number;
  studentDefault: boolean;
  classOpened: boolean;
  openedClassIds: string[];
  /** BE #423: openedClassIds와 같은 순서의 반 이름입니다. */
  openedClasses: { classId: string; className: string }[];
  chapterCount: number;
};
export type CourseLessonLinks = { courseId: string; classId: string | null; version: number; links: CourseLessonLink[] };
export type CourseLessonLinkInput = Pick<CourseLessonLink, "collectionId" | "studentDefault">;
export type LessonLinkClass = { id: string; courseId: string; name: string; studentCount: number; canOpen: boolean };
export const visibleClassLinks = (links: CourseLessonLink[], classId: string) => links.filter(link => link.published && (link.allStudents || link.studentDefault || link.openedClassIds.includes(classId)));
/** 학생에게 실제로 보이는지: 게시된 교안이 과정 수강생 공개이거나 반 하나 이상에 열려 있어야 합니다. 챕터·단계 조건은 반영하지 않습니다. */
export const linkReachesStudents = (link: Pick<CourseLessonLink, "published" | "allStudents" | "studentDefault" | "openedClassIds">) => link.published && (link.allStudents || link.studentDefault || link.openedClassIds.length > 0);
/** 게시 전인데 과정 수강생 공개가 켜진 연결. 켜 두어도 학생에게 보이지 않습니다. */
export const isContradictoryLink = (link: Pick<CourseLessonLink, "published" | "allStudents" | "studentDefault">) => !link.published && link.studentDefault;

/** BE #423 `GET /v1/academic/lesson-link-overview` 항목. 서버가 과정 선택기와 같은 표시 순서로 줍니다. */
export type LessonLinkOverviewItem = { courseId: string; courseName: string; track: string | null; linkCount: number; contradictionCount: number };
/** BE #423 `GET /v1/lesson-collections/{id}/course-links` 항목. 한 교안이 연결된 과정들입니다. */
export type CollectionCourseLink = { courseId: string; courseName: string; track: string | null; sequence: number; studentDefault: boolean; openedClasses: { classId: string; className: string }[] };
