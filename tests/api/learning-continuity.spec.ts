import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { getDefaultLearningProgram, setDefaultLearningProgram } from "../../src/entities/course/api/default-learning-program-repository";
import { addLessonCollectionChapter, type LessonRequester } from "../../src/entities/lesson/api/lesson-material-repository";
import { mapLesson, mapLessonCollection } from "../../src/entities/lesson/api/lesson-material-mapper";
import { parseLessonDto, parseLessonCollectionDto } from "../../src/entities/lesson/api/lesson-material-dto";
import { findLessonContinuation } from "../../src/entities/lesson/lesson-continuation";
import { nextTeachingDate, teacherAgendaDates } from "../../src/entities/schedule/teacher-agenda";
import type { LessonProgress } from "../../src/entities/models";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";

const lessonDto = JSON.parse(readFileSync(new URL("./fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
const collectionDto = JSON.parse(readFileSync(new URL("./fixtures/lesson-collection-page.json", import.meta.url), "utf8")).content[0];
const lesson = mapLesson(parseLessonDto(lessonDto));
const collection = mapLessonCollection(parseLessonCollectionDto(collectionDto));
const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "continuity", headers: new Headers() });
const progress = (lessonId: string, ids: string[], completed = 0): LessonProgress => ({ lessonId, units: ids.map((unitId, index) => ({ unitId, sequence: index + 1, attemptCount: 0, completedAt: index < completed ? "2027-03-02T01:00:00Z" : null, canProceed: index < completed, completionType: "READING", submissionBlockIds: [], finalResult: null })) });

test("방문 전과 학습 중을 구분하고 마지막으로 본 한 쪽의 완료를 교안 전체 완료로 보지 않는다", () => {
  const saved = progress("201", ["401", "402", "403", "404"]);
  const current = () => findLessonContinuation(collection, [lesson], { "201": saved });
  expect(current()).toMatchObject({ state: "NOT_STARTED", search: "?collection=601&chapter=201&page=401" });
  saved.units[1].visitedAt = "2027-03-02T01:00:00Z";
  expect(current()?.state).toBe("IN_PROGRESS");
  saved.units[1].completedAt = "2027-03-02T01:02:00Z";
  expect(current()).toMatchObject({ state: "IN_PROGRESS", search: "?collection=601&chapter=201&page=402" });
});

test("이어서는 완료된 첫 챕터를 건너뛰고 다음 챕터의 첫 미완료 페이지를 연다", async () => {
  const second = { ...lesson, id: "202", title: "두 번째 챕터", units: lesson.units?.map((unit, i) => ({ ...unit, id: String(500 + i) })) };
  const result = findLessonContinuation({ ...collection, lessonIds: ["201", "202"] }, [lesson, second], {
    "201": progress("201", ["401", "402", "403", "404"], 4),
    "202": progress("202", ["500", "501", "502", "503"], 1),
  });
  expect(result).toMatchObject({ state: "IN_PROGRESS", search: "?collection=601&chapter=202&page=501" });
});

test("미완료 제출 페이지와 진도 조회 실패를 건너뛰지 않는다", async () => {
  const saved = progress("201", ["401", "402", "403", "404"], 1);
  saved.units[1] = { ...saved.units[1], completionType: "SUBMISSION", submissionBlockIds: ["code-1"], finalResult: "INCORRECT" };
  expect(await findLessonContinuation(collection, [lesson], { "201": saved })).toMatchObject({ search: "?collection=601&chapter=201&page=402", state: "IN_PROGRESS" });
  expect(() => findLessonContinuation(collection, [lesson], {})).toThrow("학습 진도");
});

test("학습을 모두 마치면 마지막 페이지를 다시 볼 수 있고 로드맵은 요구하지 않는다", async () => {
  expect(await findLessonContinuation(collection, [lesson], { "201": progress("201", ["401", "402", "403", "404"], 4) })).toMatchObject({ state: "DONE", search: "?collection=601&chapter=201&page=404" });
});

test("강사 날짜는 서버 학기와 실제 평일 수업에서 오늘 다음 날짜를 선택한다", () => {
  const semester = { id: "7", name: "2027 봄", startDate: "2027-03-01", weekCount: 11, excludedDates: ["2027-03-08"], version: 0, memo: "" };
  const dates = teacherAgendaDates(semester, [{ date: "2027-03-15" }, { date: "2027-03-01" }, { date: "2027-03-22" }]);
  expect(dates.map((day) => day.iso)).toEqual(["2027-03-01", "2027-03-08", "2027-03-15", "2027-03-22"]);
  expect(dates[1]).toMatchObject({ breakWeek: true, week: "휴강" });
  expect(nextTeachingDate(dates, "2027-03-08")).toBe("2027-03-15");
  expect(nextTeachingDate(dates, "2027-03-22")).toBe("2027-03-22");
  expect(teacherAgendaDates(undefined, [{ date: "2027-03-01" }])).toEqual([]);
});

test("챕터 생성은 lesson과 collection version을 한 번의 요청으로 저장한다", async () => {
  const calls: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: LessonRequester = { async request<T>(path, options) { calls.push({ path, options }); return response({ lesson: lessonDto, collection: { ...collectionDto, version: 3 } } as T); } };
  const saved = await addLessonCollectionChapter(requester, { collectionId: "601", version: 2, lesson: { ...lesson, version: undefined } });
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({ path: "/v1/lesson-collections/601/chapters", options: { method: "POST", body: { version: 2, lesson: { title: lesson.title } } } });
  expect(saved.collection.version).toBe(3);
  const failed: LessonRequester = { async request() { throw new Error("409 충돌"); } };
  await expect(addLessonCollectionChapter(failed, { collectionId: "601", version: 2, lesson })).rejects.toThrow("409 충돌");
});

test("캠퍼스 기본 로드맵은 null과 서버 version을 보존하고 malformed 응답을 거부한다", async () => {
  const calls: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: LessonRequester = { async request<T>(path, options) { calls.push({ path, options }); return response({ programId: options?.method === "PUT" ? 61 : null, version: options?.method === "PUT" ? 3 : 2 } as T); } };
  expect(await getDefaultLearningProgram(requester)).toEqual({ programId: null, version: 2 });
  expect(await setDefaultLearningProgram(requester, { programId: "61", version: 2 })).toEqual({ programId: "61", version: 3 });
  expect(calls[1]).toMatchObject({ path: "/v1/learning-paths/programs/default", options: { body: { programId: 61, version: 2 } } });
  const malformed: LessonRequester = { async request<T>() { return response({ programId: "61", version: 2 } as T); } };
  await expect(getDefaultLearningProgram(malformed)).rejects.toThrow("기본 로드맵 정보");
});
