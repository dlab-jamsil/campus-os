import { expect, test } from "@playwright/test";
import { parseLessonCollectionDto } from "../../src/entities/lesson/api/lesson-material-dto";
import { setLessonPublication, type LessonRequester } from "../../src/entities/lesson/api/lesson-material-repository";
import type { ApiRequestOptions } from "../../src/shared/api/api-client";
const collection = { id: 601, courseId: null, title: "교안", summary: "", displayOrder: 0, version: 3, items: [], published: false };
test("공개 설정은 교안 version과 별도 명령으로 전송하고 서버 결과를 보존한다", async () => {
  const calls: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: LessonRequester = { request: async <T>(path: string, options?: ApiRequestOptions) => {
    calls.push({ path, options });
    return { data: collection as T, status: 200, headers: new Headers(), requestId: "publication" };
  } };
  await expect(setLessonPublication(requester, { collectionId: "601", published: false, version: 2 })).resolves.toMatchObject({ published: false, version: 3 });
  expect(calls).toEqual([{ path: "/v1/lesson-collections/601/publication", options: { method: "PUT", body: { published: false, version: 2 } } }]);
});
test("누락된 이전 공개 계약은 호환하되 잘못된 공개 값을 허용하지 않는다", () => {
  expect(parseLessonCollectionDto({ ...collection, published: undefined }).published).toBe(true);
  for (const published of [null, "false", 0]) expect(() => parseLessonCollectionDto({ ...collection, published })).toThrow();
});
