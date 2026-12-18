import type { LessonRequester } from "./lesson-material-repository";
import { parseLessonCollectionDto } from "./lesson-material-dto";
import { mapLessonCollection } from "./lesson-material-mapper";

export type DeleteLessonCollectionInput = { collectionId: string; version: number };
export type DeleteLessonChapterInput = DeleteLessonCollectionInput & { lessonId: string; lessonVersion: number };

const id = (value: string) => {
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1) throw new Error("교안 또는 페이지를 다시 선택해 주세요.");
  return Number(value);
};
const version = (value: number) => {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("최신 교안 정보를 다시 불러온 뒤 시도해 주세요.");
  return value;
};

export const deleteLessonCollection = async (requester: LessonRequester, input: DeleteLessonCollectionInput) => {
  await requester.request(`/v1/lesson-collections/${id(input.collectionId)}?version=${version(input.version)}`, { method: "DELETE" });
};

export const deleteExternalLesson = async (requester: LessonRequester, input: { lessonId: string; version: number }) => {
  await requester.request(`/v1/lessons/${id(input.lessonId)}?version=${version(input.version)}`, { method: "DELETE" });
};

export const deleteLessonChapter = async (requester: LessonRequester, input: DeleteLessonChapterInput) => {
  const response = await requester.request(`/v1/lesson-collections/${id(input.collectionId)}/chapters/${id(input.lessonId)}?version=${version(input.version)}&lessonVersion=${version(input.lessonVersion)}`, { method: "DELETE" });
  return mapLessonCollection(parseLessonCollectionDto(response.data));
};

export type MoveLessonPage = {
  collectionId: string;
  unitId: string;
  sourceLessonId: string;
  targetLessonId: string;
  sourceVersion: number;
  targetVersion: number;
  position: number;
};

export async function moveLessonPage(requester: LessonRequester, input: MoveLessonPage) {
  await requester.request(`/v1/lesson-collections/${id(input.collectionId)}/unit-position`, {
    method: "PATCH", body: {
      unitId: id(input.unitId), sourceLessonId: id(input.sourceLessonId), targetLessonId: id(input.targetLessonId),
      sourceVersion: version(input.sourceVersion), targetVersion: version(input.targetVersion), position: input.position,
    },
  });
}
