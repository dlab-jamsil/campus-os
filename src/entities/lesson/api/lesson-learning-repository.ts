import { rethrowLessonError } from "./lesson-errors";
import { asArray, asEnum, asId, asIsoInstant, asNonNegativeInteger, asNullableIsoInstant, asNullableString, asRecord, asString } from "../../../shared/api/wire-contract";
import { isApiError } from "../../../shared/api/api-error";
import type { LessonActivity, LessonAnswer, LessonAnswerInput, LessonLearningOverview, LessonReviewInput } from "../learning";
import type { LessonRequester } from "./lesson-material-repository";

const id = (value: string) => asId(Number(value), "id");
export const parseLessonAnswer = (raw: unknown): LessonAnswer => {
  const a = asRecord(raw);
  return { id: String(asId(a.id, "id")), lessonId: String(asId(a.lessonId, "lessonId")), unitId: String(asId(a.unitId, "unitId")), studentId: String(asId(a.studentId, "studentId")), blockId: asString(a.blockId, "blockId"), kind: asEnum(a.kind, ["choice", "short", "essay"] as const, "value"), answer: asString(a.answer, "answer"), status: asEnum(a.status, ["CORRECT", "INCORRECT", "PENDING", "APPROVED", "REVISION"] as const, "value"), feedback: asString(a.feedback, "feedback"), version: asNonNegativeInteger(a.version, "version"), submittedAt: asIsoInstant(a.submittedAt, "submittedAt"), reviewedAt: asNullableIsoInstant(a.reviewedAt, "reviewedAt") };
};
export async function submitLessonAnswer(requester: LessonRequester, input: LessonAnswerInput) {
  return parseLessonAnswer((await requester.request(`/v1/lessons/${id(input.lessonId)}/units/${id(input.unitId)}/answers`, { method: "POST", body: { submissionId: input.submissionId, blockId: input.blockId, answer: input.answer } }).catch(rethrowLessonError)).data);
}
export async function recordLessonActivity(requester: LessonRequester, input: LessonActivity) {
  const { lessonId, unitId, eventId, activeSeconds, explanationBlockId } = input;
  const body = explanationBlockId ? { eventId, activeSeconds, explanationBlockId } : { eventId, activeSeconds };
  const send = () => requester.request(`/v1/lessons/${id(lessonId)}/units/${id(unitId)}/activity`, {
    method: "PUT", body, keepalive: true,
  });
  try {
    await send();
  } catch (cause) {
    if (!isApiError(cause) || !["timeout", "network", "server"].includes(cause.kind)) throw cause;
    await send();
  }
}
export async function visitLessonPage(requester: LessonRequester, input: { lessonId: string; unitId: string }) {
  await requester.request(`/v1/lessons/${id(input.lessonId)}/units/${id(input.unitId)}/visit`, { method: "PUT" });
}
export async function getLessonLearning(requester: LessonRequester, collectionId: string, studentId: string, signal?: AbortSignal): Promise<LessonLearningOverview> {
  const data = asRecord((await requester.request(`/v1/lesson-collections/${id(collectionId)}/learning?studentId=${id(studentId)}`, { signal })).data);
  return { collectionId: String(asId(data.collectionId, "collectionId")), pages: asArray(data.pages, "pages").map(raw => {
    const row = asRecord(raw); const p = asRecord(row.progress);
    return { progress: { studentId: String(asId(p.studentId, "studentId")), studentName: asString(p.studentName, "studentName"), classNames: asString(p.classNames, "classNames"), lessonId: String(asId(p.lessonId, "lessonId")), chapterTitle: asString(p.chapterTitle, "chapterTitle"), unitId: String(asId(p.unitId, "unitId")), pageTitle: asString(p.pageTitle, "pageTitle"), visitedAt: asNullableIsoInstant(p.visitedAt, "visitedAt"), completedAt: asNullableIsoInstant(p.completedAt, "completedAt"), attemptCount: asNonNegativeInteger(p.attemptCount, "attemptCount"), finalResult: asNullableString(p.finalResult, "finalResult") }, answers: asArray(row.answers, "answers").map(parseLessonAnswer) };
  }) };
}
export async function reviewLessonAnswer(requester: LessonRequester, input: LessonReviewInput) {
  return parseLessonAnswer((await requester.request(`/v1/lesson-collections/${id(input.collectionId)}/answers/${id(input.answerId)}/review`, { method: "PUT", body: { version: input.version, approved: input.approved, feedback: input.feedback } })).data);
}
