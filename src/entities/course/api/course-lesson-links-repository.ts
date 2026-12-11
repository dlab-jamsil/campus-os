import { asArray, asBoolean, asId, asNonNegativeInteger, asRecord, asString } from "../../../shared/api/wire-contract";
import type { CourseRequester } from "./course-roadmap-repository";
import type { CollectionCourseLink, CourseLessonLinkInput, CourseLessonLinks, LessonLinkOverviewItem } from "../model/lesson-links";

const parseOpenedClasses = (value: unknown, path: string) => asArray(value, path).map((item, index) => {
  const record = asRecord(item, `${path}[${index}]`);
  return { classId: String(asId(record.classId, `${path}[${index}].classId`)), className: asString(record.className, `${path}[${index}].className`) };
});
const nullableString = (value: unknown, path: string) => value === null ? null : asString(value, path);

/** BE #410: docs/COURSE_LESSON_LINKS_API.md at 7d21367, #423 openedClasses. Preserve server array order. */
export function parseCourseLessonLinks(value: unknown): CourseLessonLinks {
  const data = asRecord(value);
  return {
    courseId: String(asId(data.courseId, "courseId")), classId: data.classId === null ? null : String(asId(data.classId, "classId")),
    version: asNonNegativeInteger(data.version, "version"),
    links: asArray(data.links, "links").map((value, index) => {
      const item = asRecord(value, `links[${index}]`);
      return { collectionId: String(asId(item.collectionId, "collectionId")), title: asString(item.title, "title"), published: asBoolean(item.published, "published"),
        sequence: asId(item.sequence, "sequence"), studentDefault: asBoolean(item.studentDefault, "studentDefault"), classOpened: asBoolean(item.classOpened, "classOpened"),
        openedClassIds: asArray(item.openedClassIds, "openedClassIds").map(id => String(asId(id, "openedClassIds[]"))),
        openedClasses: parseOpenedClasses(item.openedClasses, `links[${index}].openedClasses`), chapterCount: asNonNegativeInteger(item.chapterCount, "chapterCount") };
    }),
  };
}
const id = (value: string) => asId(Number(value), "id");
export const getCourseLessonLinks = async (requester: CourseRequester, courseId: string, signal?: AbortSignal) => parseCourseLessonLinks((await requester.request(`/v1/academic/courses/${id(courseId)}/lesson-collections`, { signal })).data);
export const saveCourseLessonLinks = async (requester: CourseRequester, courseId: string, version: number, links: CourseLessonLinkInput[]) => parseCourseLessonLinks((await requester.request(`/v1/academic/courses/${id(courseId)}/lesson-collections`, { method: "PUT", body: { version, links: links.map(link => ({ collectionId: id(link.collectionId), studentDefault: link.studentDefault })) } })).data);
export const setClassLessonOpening = async (requester: CourseRequester, classId: string, collectionId: string, version: number, opened: boolean) => parseCourseLessonLinks((await requester.request(`/v1/academic/classes/${id(classId)}/lesson-collections/${id(collectionId)}/opening`, { method: "PUT", body: { version, opened } })).data);

/** BE #423 과정 연결 개요. 강사는 담당 반이 있는 과정만 받습니다. 순서는 서버 표시 순서를 유지합니다. */
export function parseLessonLinkOverview(value: unknown): LessonLinkOverviewItem[] {
  return asArray(asRecord(value).items, "items").map((raw, index) => {
    const item = asRecord(raw, `items[${index}]`);
    return { courseId: String(asId(item.courseId, `items[${index}].courseId`)), courseName: asString(item.courseName, `items[${index}].courseName`), track: nullableString(item.track, `items[${index}].track`),
      linkCount: asNonNegativeInteger(item.linkCount, `items[${index}].linkCount`), contradictionCount: asNonNegativeInteger(item.contradictionCount, `items[${index}].contradictionCount`) };
  });
}
export function parseCollectionCourseLinks(value: unknown): CollectionCourseLink[] {
  return asArray(asRecord(value).items, "items").map((raw, index) => {
    const item = asRecord(raw, `items[${index}]`);
    return { courseId: String(asId(item.courseId, `items[${index}].courseId`)), courseName: asString(item.courseName, `items[${index}].courseName`), track: nullableString(item.track, `items[${index}].track`),
      sequence: asId(item.sequence, `items[${index}].sequence`), studentDefault: asBoolean(item.studentDefault, `items[${index}].studentDefault`), openedClasses: parseOpenedClasses(item.openedClasses, `items[${index}].openedClasses`) };
  });
}
export const getLessonLinkOverview = async (requester: CourseRequester, signal?: AbortSignal) => parseLessonLinkOverview((await requester.request("/v1/academic/lesson-link-overview", { signal })).data);
export const getCollectionCourseLinks = async (requester: CourseRequester, collectionId: string, signal?: AbortSignal) => parseCollectionCourseLinks((await requester.request(`/v1/lesson-collections/${id(collectionId)}/course-links`, { signal })).data);
/** BE #410 반 응답: 해당 반 담당 강사도 읽을 수 있고 links는 과정 연결 순서(sequence 오름차순)입니다. */
export const getClassLessonLinks = async (requester: CourseRequester, classId: string, signal?: AbortSignal) => parseCourseLessonLinks((await requester.request(`/v1/academic/classes/${id(classId)}/lesson-collections`, { signal })).data);
