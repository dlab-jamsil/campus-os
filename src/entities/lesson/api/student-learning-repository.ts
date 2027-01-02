import { learningAssessment } from "./learning-assessment";
import { ApiError } from "../../../shared/api/api-error";
import {
  asArray, asBoolean, asEnum, asId, asIsoDate, asIsoInstant, asNonNegativeInteger,
  asNullableIsoInstant, asNullableString, asRecord, asString, WireContractError,
} from "../../../shared/api/wire-contract";
import type { LessonRequester } from "./lesson-material-repository";

function result(row: Record<string, unknown>) {
  return {
    blockId: asString(row.blockId, "blockId"),
    kind: asString(row.kind, "kind"),
    status: asEnum(row.status, ["CORRECT", "INCORRECT", "PENDING", "REVISION", "APPROVED", "ERROR"] as const, "status"),
    submittedAt: asIsoInstant(row.submittedAt, "submittedAt"),
  };
}
function page(value: unknown) {
  const p = asRecord(value, "page");
  return {
    collectionIds: asArray(p.collectionIds, "collectionIds").map(v => asId(v, "collectionId")),
    lessonId: asId(p.lessonId, "lessonId"), chapterTitle: asString(p.chapterTitle, "chapterTitle"),
    unitId: asId(p.unitId, "unitId"), pageTitle: asString(p.pageTitle, "pageTitle"),
    visitedAt: asNullableIsoInstant(p.visitedAt, "visitedAt"),
    completedAt: asNullableIsoInstant(p.completedAt, "completedAt"),
    activeSeconds: p.activeSeconds === null ? null : asNonNegativeInteger(p.activeSeconds, "activeSeconds"),
    todayActiveSeconds: p.todayActiveSeconds === null ? null : asNonNegativeInteger(p.todayActiveSeconds, "todayActiveSeconds"),
    explanationCount: asNonNegativeInteger(p.explanationCount, "explanationCount"),
    lastExplanationAt: asNullableIsoInstant(p.lastExplanationAt, "lastExplanationAt"),
    blocks: asArray(p.blocks, "blocks").map(value => {
      const b = asRecord(value, "block");
      return { ...result(b), attempts: asNonNegativeInteger(b.attempts, "attempts"),
        todayAttempts: asNonNegativeInteger(b.todayAttempts, "todayAttempts"), solvedToday: asBoolean(b.solvedToday, "solvedToday") };
    }),
  };
}

function unavailable(error: unknown): never {
  if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
    throw new Error("담당 학생과 배정된 교안인지 확인해 주세요. 이 기록을 볼 수 없습니다.");
  }
  throw new Error("학습 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
}

export function studentLearningAccess(requester: LessonRequester) {
  const path = (studentId: number) => `/v1/students/${asId(studentId, "studentId")}/learning`;
  return {
    assessment: learningAssessment(requester),
    async summary(studentId: number, collectionId: number | null, signal: AbortSignal) {
      const query = collectionId === null ? "" : `?collectionId=${asId(collectionId, "collectionId")}`;
      const data = asRecord((await requester.request(path(studentId) + query, { signal }).catch(unavailable)).data);
      if (asId(data.studentId, "studentId") !== studentId) throw new WireContractError("studentId", "requested student");
      return {
        studentId, studentName: asString(data.studentName, "studentName"), today: asIsoDate(data.today, "today"),
        collections: asArray(data.collections, "collections").map(value => {
          const c = asRecord(value, "collection");
          return { collectionId: asId(c.collectionId, "collectionId"), title: asString(c.title, "title") };
        }),
        pages: asArray(data.pages, "pages").map(page),
      };
    },
    async attempts(studentId: number, unitId: number, beforeId: number | null, signal: AbortSignal) {
      const query = beforeId === null ? "" : `?beforeId=${asId(beforeId, "beforeId")}`;
      const url = `${path(studentId)}/units/${asId(unitId, "unitId")}/attempts${query}`;
      const data = asRecord((await requester.request(url, { signal }).catch(unavailable)).data);
      return {
        items: asArray(data.items, "items").map(value => {
          const a = asRecord(value, "attempt");
          return { ...result(a), id: asId(a.id, "id"), answer: asNullableString(a.answer, "answer"), feedback: asNullableString(a.feedback, "feedback") };
        }),
        hasMore: asBoolean(data.hasMore, "hasMore"),
      };
    },
  };
}
