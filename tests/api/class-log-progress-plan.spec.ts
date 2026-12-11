import { expect, test } from "@playwright/test";
import { loadProgressPlan } from "../../src/entities/class-log/api/progress-plan-repository";
import { buildProgressOptions, nextProgressOption, suggestProgress, type ProgressPlan } from "../../src/entities/class-log/progress-plan";
import { previousClassSessions } from "../../src/entities/class-log/previous-sessions";
import type { AuthenticatedRequester } from "../../src/entities/schedule/api/schedule-repository";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";
import { ApiError } from "../../src/shared/api/api-error";
import { classLogResponse } from "../e2e/support/teacher-home-mock";

const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "progress-plan-test", headers: new Headers() });
const options = buildProgressOptions([{ id: "1", title: "Python 기초", chapters: ["변수", "반복문"] }, { id: "2", title: "Python 응용", chapters: ["리스트"] }]);
const plan = (overrides: Partial<ProgressPlan>): ProgressPlan => ({ options, previous: null, hasEarlierSessions: true, previousError: false, ...overrides });

test("진도 목록은 교안 순서와 챕터 번호로 class-log progress 문자열을 만든다", () => {
  expect(options.map(option => option.label)).toEqual(["Python 기초 · 1강 변수", "Python 기초 · 2강 반복문", "Python 응용 · 1강 리스트"]);
  expect(nextProgressOption(options, "Python 기초 · 2강 반복문")?.label).toBe("Python 응용 · 1강 리스트");
  expect(nextProgressOption(options, "Python 응용 · 1강 리스트")).toBeNull();
  expect(nextProgressOption(options, "자유 입력")).toBeNull();
});

test("기본 진도는 직전 기록 다음 챕터이며 근거가 없으면 추측하지 않는다", () => {
  const previous = { sessionId: "9", date: "2026-08-15", progress: "Python 기초 · 1강 변수" };
  expect(suggestProgress(plan({ previous }))).toMatchObject({ kind: "next", option: { label: "Python 기초 · 2강 반복문" } });
  expect(suggestProgress(plan({ hasEarlierSessions: false }))).toMatchObject({ kind: "first", option: { label: "Python 기초 · 1강 변수" } });
  expect(suggestProgress(plan({}))).toEqual({ kind: "no-previous" });
  expect(suggestProgress(plan({ previous: { ...previous, progress: "직접 쓴 진도" } }))).toMatchObject({ kind: "unmatched" });
  expect(suggestProgress(plan({ previous: { ...previous, progress: "Python 응용 · 1강 리스트" } }))).toMatchObject({ kind: "finished" });
  expect(suggestProgress(plan({ previousError: true, previous }))).toEqual({ kind: "previous-error" });
  expect(suggestProgress(plan({ options: [] }))).toEqual({ kind: "no-lessons" });
});

test("이전 회차는 같은 반에서 먼저 시작한 회차만 최근 순으로 고른다", () => {
  const current = { id: "3", classId: "7", date: "2026-08-22", startsAt: "10:00:00" };
  expect(previousClassSessions([
    { id: "1", classId: "7", date: "2026-08-08", startsAt: "10:00:00" }, { id: "2", classId: "7", date: "2026-08-15", startsAt: "10:00:00" },
    current, { id: "4", classId: "8", date: "2026-08-15", startsAt: "10:00:00" }, { id: "5", classId: "7", date: "2026-08-29", startsAt: "10:00:00" },
  ], current)).toEqual([{ id: "2", date: "2026-08-15" }, { id: "1", date: "2026-08-08" }]);
});

test("반 교안 연결·목차·이전 기록 계약만 읽고 게시 교안만 순서대로 쓴다", async () => {
  const paths: string[] = [];
  const requester: AuthenticatedRequester = { async request<T>(path: string, _options?: ApiRequestOptions) {
    paths.push(path);
    if (path === "/v1/academic/classes/7/lesson-collections") return response({ courseId: 71, classId: 7, version: 1, links: [
      { collectionId: 12, title: "응용", published: true, sequence: 2, studentDefault: true, classOpened: false, openedClassIds: [], openedClasses: [], chapterCount: 1 },
      { collectionId: 11, title: "기초", published: true, sequence: 1, studentDefault: true, classOpened: false, openedClassIds: [], openedClasses: [], chapterCount: 2 },
      { collectionId: 13, title: "초안", published: false, sequence: 3, studentDefault: false, classOpened: false, openedClassIds: [], openedClasses: [], chapterCount: 1 },
    ] } as T);
    const collection = path.match(/^\/v1\/lesson-collections\/(\d+)$/);
    if (collection) {
      const id = Number(collection[1]); const titles = id === 11 ? ["변수", "반복문"] : ["리스트"];
      return response({ id, courseId: 71, title: id === 11 ? "기초" : "응용", summary: null, displayOrder: 0, version: 1, published: true, items: titles.map((title, index) => ({ id: id * 10 + index, sequence: index + 1, lessonId: id * 100 + index, title, audience: "STUDENT" })).reverse() } as T);
    }
    if (path === "/v1/class-logs/sessions/21") throw new ApiError({ kind: "http", status: 404, message: "없음" });
    if (path === "/v1/class-logs/sessions/20") return response({ ...classLogResponse, sessionId: 20, progress: "기초 · 1강 변수" } as T);
    throw new Error(`unexpected ${path}`);
  } };
  const result = await loadProgressPlan(requester, { classId: "7", previousSessions: [{ id: "21", date: "2026-08-15" }, { id: "20", date: "2026-08-08" }, { id: "19", date: "2026-08-01" }] });
  expect(result.options.map(option => option.label)).toEqual(["기초 · 1강 변수", "기초 · 2강 반복문", "응용 · 1강 리스트"]);
  expect(result.previous).toEqual({ sessionId: "20", date: "2026-08-08", progress: "기초 · 1강 변수" });
  expect(paths).not.toContain("/v1/lesson-collections/13");
  expect(paths).not.toContain("/v1/class-logs/sessions/19");
  expect(suggestProgress(result)).toMatchObject({ kind: "next", option: { label: "기초 · 2강 반복문" } });
});

test("이전 기록 조회 실패는 빈 기록으로 바꾸지 않는다", async () => {
  const requester: AuthenticatedRequester = { async request<T>(path: string) {
    if (path.endsWith("/lesson-collections")) return response({ courseId: 71, classId: 7, version: 1, links: [] } as T);
    throw new ApiError({ kind: "http", status: 500, message: "서버 오류" });
  } };
  const result = await loadProgressPlan(requester, { classId: "7", previousSessions: [{ id: "21", date: "2026-08-15" }] });
  expect(result.previousError).toBe(true);
  expect(result.previous).toBeNull();
});
