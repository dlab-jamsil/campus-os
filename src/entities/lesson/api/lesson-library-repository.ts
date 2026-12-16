import { asArray, asBoolean, asId, asNonNegativeInteger, asNullableIsoInstant, asRecord, asString, parsePageFields } from "../../../shared/api/wire-contract";
import type { LessonLibraryAttention, LessonLibraryItem, LessonLibraryQuery, LessonLibrarySummary } from "../library-summary";
import type { LessonRequester } from "./lesson-material-repository";

const count = (record: Record<string, unknown>, key: string, path: string) => asNonNegativeInteger(record[key], `${path}.${key}`);

const parseItem = (raw: unknown, path: string): LessonLibraryItem => {
  const item = asRecord(raw, path);
  const links = asRecord(item.courseLinks, `${path}.courseLinks`);
  const first = links.first === null ? null : asRecord(links.first, `${path}.courseLinks.first`);
  const visibility = asRecord(item.visibility, `${path}.visibility`);
  return {
    collectionId: String(asId(item.collectionId, `${path}.collectionId`)),
    title: asString(item.title, `${path}.title`),
    allStudents: item.allStudents === true, published: asBoolean(item.published, `${path}.published`),
    chapterCount: count(item, "chapterCount", path),
    unitCount: count(item, "unitCount", path),
    updatedAt: asNullableIsoInstant(item.updatedAt ?? null, `${path}.updatedAt`),
    courseLinks: {
      count: count(links, "count", `${path}.courseLinks`),
      first: first && { courseId: String(asId(first.courseId, `${path}.courseLinks.first.courseId`)), courseName: asString(first.courseName, `${path}.courseLinks.first.courseName`) },
    },
    visibility: {
      studentDefaultLinkCount: count(visibility, "studentDefaultLinkCount", `${path}.visibility`),
      openedClassCount: count(visibility, "openedClassCount", `${path}.visibility`),
      contradiction: asBoolean(visibility.contradiction, `${path}.visibility.contradiction`),
    },
    progressTargetStudentCount: item.progressTargetStudentCount == null ? null : count(item, "progressTargetStudentCount", path),
    inProgressStudentCount: item.inProgressStudentCount == null ? null : count(item, "inProgressStudentCount", path),
    completedStudentCount: item.completedStudentCount == null ? null : count(item, "completedStudentCount", path),
    learningStudentCount: count(item, "learningStudentCount", path),
    pendingReviewCount: count(item, "pendingReviewCount", path),
  };
};

const parseAttention = (raw: unknown): LessonLibraryAttention => {
  const path = "response.attention";
  const attention = asRecord(raw, path);
  return {
    pendingReviewCount: count(attention, "pendingReviewCount", path),
    pendingReviewCollectionCount: count(attention, "pendingReviewCollectionCount", path),
    pendingReviewStudentCount: count(attention, "pendingReviewStudentCount", path),
    contradictionLinkCount: count(attention, "contradictionLinkCount", path),
    emptyCollectionCount: count(attention, "emptyCollectionCount", path),
  };
};

export const parseLessonLibrarySummary = (raw: unknown): LessonLibrarySummary => {
  const data = asRecord(raw);
  return {
    content: asArray(data.content, "response.content").map((item, index) => parseItem(item, `response.content[${index}]`)),
    ...parsePageFields(data, "response"),
    attention: parseAttention(data.attention),
  };
};

export async function getLessonLibrarySummary(requester: LessonRequester, input: LessonLibraryQuery, signal?: AbortSignal) {
  const params = new URLSearchParams({ status: input.status, scope: input.scope, sort: input.sort, page: String(input.page), size: String(input.size) });
  if (input.query.trim()) params.set("query", input.query.trim());
  if (input.courseId) params.set("courseId", String(asId(Number(input.courseId), "courseId")));
  return parseLessonLibrarySummary((await requester.request(`/v1/lesson-collections/summary?${params}`, { signal })).data);
}
