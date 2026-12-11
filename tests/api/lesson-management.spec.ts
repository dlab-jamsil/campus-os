import { expect, test } from "@playwright/test";
import { deleteLessonChapter, deleteLessonCollection } from "../../src/entities/lesson/api/lesson-management-repository";
import type { LessonRequester } from "../../src/entities/lesson/api/lesson-material-repository";
import type { ApiRequestOptions } from "../../src/shared/api/api-client";

test("삭제는 교안·챕터 버전을 전달하고 서버가 반환한 목차와 버전을 보존한다", async () => {
  const calls: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: LessonRequester = { request: async <T>(path: string, options?: ApiRequestOptions) => {
    calls.push({ path, options });
    return { status: 200, headers: new Headers(), requestId: "delete", data: { id: 601, title: "남은 교안", summary: "", courseId: null, displayOrder: 0, version: 4, published: false, items: [] } as T };
  } };
  await expect(deleteLessonChapter(requester, { collectionId: "601", lessonId: "201", version: 3, lessonVersion: 2 })).resolves.toMatchObject({ lessonIds: [], version: 4, published: false });
  await deleteLessonCollection(requester, { collectionId: "601", version: 4 });
  expect(calls).toEqual([
    { path: "/v1/lesson-collections/601/chapters/201?version=3&lessonVersion=2", options: { method: "DELETE" } },
    { path: "/v1/lesson-collections/601?version=4", options: { method: "DELETE" } },
  ]);
});

test("유효하지 않은 삭제 대상과 버전은 요청 전에 막는다", async () => {
  let calls = 0;
  const requester: LessonRequester = { request: async () => { calls++; throw new Error("호출되면 안 됨"); } };
  for (const collectionId of ["", "-1", "Infinity", "1.5", "../201"]) await expect(deleteLessonCollection(requester, { collectionId, version: 0 })).rejects.toThrow("다시 선택");
  for (const version of [-1, NaN, Infinity, 0.1]) await expect(deleteLessonChapter(requester, { collectionId: "601", lessonId: "201", version: 0, lessonVersion: version })).rejects.toThrow("최신 교안");
  expect(calls).toBe(0);
});
