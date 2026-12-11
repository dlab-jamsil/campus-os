import { asArray, asBoolean, asEnum, asId, asIsoInstant, asNonNegativeInteger, asNullableIsoInstant, asRecord, asString, parsePageFields, WireContractError } from "../../../shared/api/wire-contract";
import type { LearningChapterSummary, LearningStudentRow, LessonLearningSummary, LessonListPage, LessonReviewQueueItem, LessonReviewQueueQuery, LearningSummaryQuery } from "../learning-summary";
import type { LessonRequester } from "./lesson-material-repository";

const rate = (value: unknown, path: string) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) throw new WireContractError(path, "rate 0..1");
  return value;
};
const idString = (value: unknown, path: string) => String(asId(value, path));
const parsePage = <T>(raw: unknown, path: string, item: (value: unknown, path: string) => T): LessonListPage<T> => {
  const record = asRecord(raw, path);
  return { content: asArray(record.content, `${path}.content`).map((value, index) => item(value, `${path}.content[${index}]`)), ...parsePageFields(record, path) };
};
const parseChapter = (raw: unknown, path: string): LearningChapterSummary => {
  const c = asRecord(raw, path);
  return { targetStudentCount: c.targetStudentCount == null ? null : asNonNegativeInteger(c.targetStudentCount, `${path}.targetStudentCount`), inProgressStudentCount: c.inProgressStudentCount == null ? null : asNonNegativeInteger(c.inProgressStudentCount, `${path}.inProgressStudentCount`), completedStudentCount: c.completedStudentCount == null ? null : asNonNegativeInteger(c.completedStudentCount, `${path}.completedStudentCount`), chapterId: idString(c.chapterId, `${path}.chapterId`), sequence: asNonNegativeInteger(c.sequence, `${path}.sequence`), title: asString(c.title, `${path}.title`), unitCount: asNonNegativeInteger(c.unitCount, `${path}.unitCount`), practiceCount: asNonNegativeInteger(c.practiceCount, `${path}.practiceCount`), quizCount: asNonNegativeInteger(c.quizCount, `${path}.quizCount`), published: asBoolean(c.published, `${path}.published`), completionRate: rate(c.completionRate, `${path}.completionRate`), pendingReviewCount: asNonNegativeInteger(c.pendingReviewCount, `${path}.pendingReviewCount`) };
};
const parseStudent = (raw: unknown, path: string): LearningStudentRow => {
  const s = asRecord(raw, path);
  const stalled = s.stalledAt == null ? null : asRecord(s.stalledAt, `${path}.stalledAt`);
  return {
    studentId: idString(s.studentId, `${path}.studentId`), name: asString(s.name, `${path}.name`), className: asString(s.className, `${path}.className`),
    completedUnitCount: asNonNegativeInteger(s.completedUnitCount, `${path}.completedUnitCount`), totalUnitCount: asNonNegativeInteger(s.totalUnitCount, `${path}.totalUnitCount`),
    progressRate: rate(s.progressRate, `${path}.progressRate`), lastLearnedAt: asNullableIsoInstant(s.lastLearnedAt, `${path}.lastLearnedAt`),
    risk: s.risk == null ? null : asEnum(s.risk, ["NOT_STARTED", "STALLED", "LOW_PROGRESS"] as const, `${path}.risk`),
    stalledAt: stalled && { chapterId: idString(stalled.chapterId, `${path}.stalledAt.chapterId`), chapterTitle: asString(stalled.chapterTitle, `${path}.stalledAt.chapterTitle`), unitId: idString(stalled.unitId, `${path}.stalledAt.unitId`), unitTitle: asString(stalled.unitTitle, `${path}.stalledAt.unitTitle`) },
    pendingReviewCount: asNonNegativeInteger(s.pendingReviewCount, `${path}.pendingReviewCount`),
    chapterProgress: asArray(s.chapterProgress, `${path}.chapterProgress`).map((value, index) => { const p = asRecord(value, `${path}.chapterProgress[${index}]`); return { chapterId: idString(p.chapterId, `${path}.chapterProgress[${index}].chapterId`), completionRate: rate(p.completionRate, `${path}.chapterProgress[${index}].completionRate`), pendingReview: asBoolean(p.pendingReview, `${path}.chapterProgress[${index}].pendingReview`) }; }),
  };
};
const parseQueueItem = (raw: unknown, path: string): LessonReviewQueueItem => {
  const q = asRecord(raw, path);
  return { answerId: idString(q.answerId, `${path}.answerId`), collectionId: idString(q.collectionId, `${path}.collectionId`), collectionTitle: asString(q.collectionTitle, `${path}.collectionTitle`), lessonId: idString(q.lessonId, `${path}.lessonId`), unitId: idString(q.unitId, `${path}.unitId`), chapterTitle: asString(q.chapterTitle, `${path}.chapterTitle`), unitTitle: asString(q.unitTitle, `${path}.unitTitle`), answerType: asString(q.answerType, `${path}.answerType`), studentId: idString(q.studentId, `${path}.studentId`), studentName: asString(q.studentName, `${path}.studentName`), className: asString(q.className, `${path}.className`), submittedAt: asIsoInstant(q.submittedAt, `${path}.submittedAt`), version: asNonNegativeInteger(q.version, `${path}.version`) };
};
const pathId = (value: string) => asId(Number(value), "id");

export async function getLessonLearningSummary(requester: LessonRequester, input: LearningSummaryQuery, signal?: AbortSignal): Promise<LessonLearningSummary> {
  const params = new URLSearchParams({ sort: input.sort, page: String(input.page), size: String(input.size) });
  if (input.classId) params.set("classId", input.classId);
  if (input.query.trim()) params.set("query", input.query.trim());
  const data = asRecord((await requester.request(`/v1/lesson-collections/${pathId(input.collectionId)}/learning/summary?${params}`, { signal })).data);
  const totals = asRecord(data.totals, "totals");
  const attention = asRecord(data.attentionStudents, "attentionStudents");
  return {
    totals: { targetStudentCount: asNonNegativeInteger(totals.targetStudentCount, "totals.targetStudentCount"), unitCompletionRate: rate(totals.unitCompletionRate, "totals.unitCompletionRate"), learningStudentCount: asNonNegativeInteger(totals.learningStudentCount, "totals.learningStudentCount"), notStartedCount: asNonNegativeInteger(totals.notStartedCount, "totals.notStartedCount"), pendingReviewCount: asNonNegativeInteger(totals.pendingReviewCount, "totals.pendingReviewCount") },
    chapters: asArray(data.chapters, "chapters").map((value, index) => parseChapter(value, `chapters[${index}]`)),
    students: parsePage(data.students, "students", parseStudent),
    attentionStudents: { content: asArray(attention.content, "attentionStudents.content").map((value, index) => parseStudent(value, `attentionStudents.content[${index}]`)), totalElements: asNonNegativeInteger(attention.totalElements, "attentionStudents.totalElements") },
  };
}

export async function getLessonReviewQueue(requester: LessonRequester, input: LessonReviewQueueQuery, signal?: AbortSignal): Promise<LessonListPage<LessonReviewQueueItem>> {
  const params = new URLSearchParams(input.collectionId ? { collectionId: String(pathId(input.collectionId)) } : {});
  params.set("page", String(input.page)); params.set("size", String(input.size));
  if (input.classId) params.set("classId", input.classId);
  return parsePage((await requester.request(`/v1/lesson-review-queue?${params}`, { signal })).data, "reviewQueue", parseQueueItem);
}
