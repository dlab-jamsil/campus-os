import { asArray, asEnum, asId, asNonNegativeInteger, asNullableIsoInstant, asRecord, asString } from "../../../shared/api/wire-contract";
import { myLearningStates, type MyLearning, type MyLearningCollection, type MyLearningContinue } from "../my-learning";
import type { LessonRequester } from "./lesson-material-repository";

const count = (record: Record<string, unknown>, key: string, path: string) => asNonNegativeInteger(record[key], `${path}.${key}`);
const id = (record: Record<string, unknown>, key: string, path: string) => String(asId(record[key], `${path}.${key}`));

const parseContinue = (raw: unknown): MyLearningContinue | null => {
  if (raw === null || raw === undefined) return null;
  const path = "response.continue";
  const item = asRecord(raw, path);
  return {
    collectionId: id(item, "collectionId", path),
    collectionTitle: asString(item.collectionTitle, `${path}.collectionTitle`),
    lessonId: id(item, "lessonId", path),
    chapterTitle: asString(item.chapterTitle, `${path}.chapterTitle`),
    unitId: id(item, "unitId", path),
    unitSequence: count(item, "unitSequence", path),
    unitTitle: asString(item.unitTitle, `${path}.unitTitle`),
    completedUnitCount: count(item, "completedUnitCount", path),
    totalUnitCount: count(item, "totalUnitCount", path),
  };
};

const parseCollection = (raw: unknown, path: string): MyLearningCollection => {
  const item = asRecord(raw, path);
  return {
    collectionId: id(item, "collectionId", path),
    title: asString(item.title, `${path}.title`),
    state: asEnum(item.state, myLearningStates, `${path}.state`),
    completedUnitCount: count(item, "completedUnitCount", path),
    totalUnitCount: count(item, "totalUnitCount", path),
    completedChapterCount: count(item, "completedChapterCount", path),
    totalChapterCount: count(item, "totalChapterCount", path),
    lastLearnedAt: asNullableIsoInstant(item.lastLearnedAt ?? null, `${path}.lastLearnedAt`),
  };
};

export const parseMyLearning = (raw: unknown): MyLearning => {
  const data = asRecord(raw);
  return {
    continue: parseContinue(data.continue),
    collections: asArray(data.collections, "response.collections").map((item, index) => parseCollection(item, `response.collections[${index}]`)),
  };
};

/** 학생 본인만 호출합니다. 다른 역할은 서버가 403 STUDENT_ACCOUNT_REQUIRED로 거부합니다. */
export async function getMyLearning(requester: LessonRequester, signal?: AbortSignal) {
  return parseMyLearning((await requester.request("/v1/lessons/my-learning", { signal })).data);
}
