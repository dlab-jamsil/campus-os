import { expect, test } from "@playwright/test";
import { deleteProgram, deleteStage, deleteTrack, getCourses, getPrograms, getStudentProgress, reorderPrograms, reorderStages, reorderTracks, saveCourse, saveProgram, saveStage, saveTrack, updateStudentProgress, type CourseRequester } from "../../src/entities/course/api/course-roadmap-repository";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";
import { nextStageSequence, nextTrackOrder } from "../../src/entities/course/lib/roadmap-order";

const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "course", headers: new Headers() });
const course = { id: 71, code: "generated-71", name: "Python C1", category: "PYTHON", target: "초등 고학년", description: "기본 문법", durationMinutes: 120, status: "ACTIVE", version: 3 };
const stage = { id: 91, courseId: 71, courseName: "Python C1", description: "for와 while", sequence: 1, version: 5 };
const track = { id: 81, name: "파이썬", description: "기초 경로", order: 0, style: "BLUE", version: 4, nextTracks: [{ id: 82, name: "심화" }], stages: [stage] };
const program = { id: 61, name: "정규 수업 과정", description: "기초부터 심화까지", order: 0, version: 2, tracks: [track] };

test("수업 목록은 서버 식별자와 version을 보존한다", async () => {
  let path = "";
  const requester: CourseRequester = { async request<T>(next): Promise<ApiResponse<T>> { path = next; return response([course] as T); } };
  const result = await getCourses(requester, true);
  expect(path).toBe("/v1/academic/courses?includeInactive=true");
  expect(result[0]).toMatchObject({ id: "71", name: "Python C1", version: 3 });
});

test("수업 저장은 사용자가 관리하지 않는 코드를 보내지 않는다", async () => {
  let request: { path: string; options?: ApiRequestOptions } | null = null;
  const requester: CourseRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { request = { path, options }; return response({ ...course, name: "Python C1 개정", version: 4 } as T); } };
  await saveCourse(requester, { id: "71", version: 3, name: " Python C1 개정 ", category: "Python", target: "초등 고학년", description: "개정", durationMinutes: 120, status: "준비 중" });
  expect(request).toEqual({ path: "/v1/academic/courses/71", options: { method: "PUT", body: { name: "Python C1 개정", category: "PYTHON", target: "초등 고학년", description: "개정", durationMinutes: 120, status: "DRAFT", version: 3 } } });
});

test("과정은 트랙과 수업 노드를 중첩해 조회한다", async () => {
  let path = "";
  const requester: CourseRequester = { async request<T>(next): Promise<ApiResponse<T>> { path = next; return response([program] as T); } };
  const result = await getPrograms(requester);
  expect(path).toBe("/v1/learning-paths/programs");
  expect(result[0]).toMatchObject({ id: "61", name: "정규 수업 과정", tracks: [{ id: "81", items: [{ courseName: "Python C1" }] }] });
});

test("과정·트랙 CRUD는 program scope와 version을 사용한다", async () => {
  const requests: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: CourseRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { requests.push({ path, options }); return response((path.includes("tracks") ? track : program) as T); } };
  await saveProgram(requester, { name: "정규", description: "설명", order: 0 });
  await saveTrack(requester, { programId: "61", label: "파이썬", description: "기초", tone: "blue", order: 0, nextGroupIds: ["82"] });
  await deleteProgram(requester, { id: "61", version: 2 });
  await deleteTrack(requester, "61", { id: "81", version: 4 });
  expect(requests.map(({ path }) => path)).toEqual(["/v1/learning-paths/programs", "/v1/learning-paths/programs/61/tracks", "/v1/learning-paths/programs/61", "/v1/learning-paths/programs/61/tracks/81"]);
});

test("트랙 수업 저장은 코드 없이 nested program 경로를 사용한다", async () => {
  let request: { path: string; options?: ApiRequestOptions } | null = null;
  const requester: CourseRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { request = { path, options }; return response(stage as T); } };
  await saveStage(requester, "61", "81", { courseId: "71", detail: "for와 while", sequence: 1 });
  expect(request).toEqual({ path: "/v1/learning-paths/programs/61/tracks/81/stages", options: { method: "POST", body: { courseId: 71, description: "for와 while", sequence: 1 } } });
});

test("모든 순서 변경과 단계 삭제는 program scope를 보존한다", async () => {
  const requests: string[] = [];
  const requester: CourseRequester = { async request<T>(path): Promise<ApiResponse<T>> { requests.push(path); return response((path.endsWith("stages/order") ? [stage] : path.endsWith("tracks/order") ? [track] : [program]) as T); } };
  await reorderPrograms(requester, [{ id: "61", version: 2 }]);
  await reorderTracks(requester, "61", [{ id: "81", version: 4 }]);
  await reorderStages(requester, "61", "81", [{ id: "91", version: 5 }]);
  await deleteStage(requester, "61", "81", { id: "91", version: 5 });
  expect(requests).toEqual(["/v1/learning-paths/programs/order", "/v1/learning-paths/programs/61/tracks/order", "/v1/learning-paths/programs/61/tracks/81/stages/order", "/v1/learning-paths/programs/61/tracks/81/stages/91"]);
});

test("학생 진도는 수강 과정과 단계 상태만 표시한다", async () => {
  const progress = { studentId: 4, currentStage: { id: 91, trackId: 81, trackName: "파이썬", courseId: 71, courseName: "Python C1" }, recommendedStage: null, latestAttemptId: null, version: 6, programs: [{ ...program, tracks: [{ ...track, stages: [{ ...stage, status: "CURRENT" }] }] }] };
  const requests: string[] = [];
  const requester: CourseRequester = { async request<T>(path): Promise<ApiResponse<T>> { requests.push(path); return response(progress as T); } };
  const loaded = await getStudentProgress(requester, "4");
  await updateStudentProgress(requester, { studentId: "4", stageId: "91", version: 6 });
  expect(loaded.programs[0].tracks[0].items[0].status).toBe("CURRENT");
  expect(requests).toEqual(["/v1/learning-paths/students/4", "/v1/learning-paths/students/4/current-stage"]);
});

test("계약에 없는 상태와 안전하지 않은 식별자를 거부한다", async () => {
  const requester = (data: unknown): CourseRequester => ({ async request<T>(): Promise<ApiResponse<T>> { return response(data as T); } });
  await expect(getPrograms(requester([{ ...program, id: "61" }]))).rejects.toThrow(expect.objectContaining({ path: expect.stringMatching(/id/) }));
  await expect(getStudentProgress(requester({ studentId: 4, currentStage: null, recommendedStage: null, latestAttemptId: null, version: 0, programs: [{ ...program, tracks: [{ ...track, stages: [{ ...stage, status: "UNKNOWN" }] }] }] }), "4")).rejects.toThrow(expect.objectContaining({ path: expect.stringMatching(/status/) }));
});

test("삭제로 순번에 빈자리가 생겨도 최대 순번 다음에 추가한다", () => {
  expect(nextTrackOrder([{ order: 0 }, { order: 2 }])).toBe(3);
  expect(nextStageSequence([{ sequence: 1 }, { sequence: 3 }])).toBe(4);
});
