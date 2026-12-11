import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
  completeLessonUnit, getClassLessonAssignment, getLessonCodeRuntimes, getLessonCollectionClassAssignment, getLessonCollections, getLessonProgress, getLessons, replaceClassLessonAssignment, replaceLessonCollectionClassAssignment, runLessonCode, saveLessonCollection, saveLessonRecord, submitLessonCode, uploadLessonAttachment, type LessonRequester,
} from "../../src/entities/lesson/api/lesson-material-repository";
import { parseLessonDto } from "../../src/entities/lesson/api/lesson-material-dto";
import { mapLesson } from "../../src/entities/lesson/api/lesson-material-mapper";
import type { ApiRequestOptions, ApiResponse } from "../../src/shared/api/api-client";
import type { Lesson } from "../../src/entities/models";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as unknown;
const response = <T>(data: T): ApiResponse<T> => ({ data, status: 200, requestId: "lessons", headers: new Headers() });

test("교안과 컬렉션 목록은 content envelope와 stable lesson/unit/attachment ID를 보존한다", async () => {
  const paths: string[] = [];
  const requester: LessonRequester = { async request<T>(path): Promise<ApiResponse<T>> {
    paths.push(path);
    return response((path.startsWith("/v1/lesson-collections") ? fixture("lesson-collection-page.json") : fixture("lesson-page.json")) as T);
  } };

  const [lessons, collections] = await Promise.all([getLessons(requester), getLessonCollections(requester)]);

  expect(paths).toEqual(["/v1/lessons?page=0&size=100", "/v1/lesson-collections?page=0&size=100"]);
  expect(lessons[0]).toMatchObject({ id: "201", courseId: "71", version: 3, unitId: "401", visibility: "학생 공개", resources: [{ id: "501", kind: "link" }, { id: "502", uploadId: "702", kind: "file", contentType: "application/pdf", sizeBytes: 1024 }] });
  expect(lessons[0].units?.map((unit) => ({ id: unit.id, sequence: unit.sequence, title: unit.title }))).toEqual([
    { id: "401", sequence: 1, title: "변수와 자료형" },
    { id: "402", sequence: 2, title: "문자열과 입력" },
    { id: "403", sequence: 3, title: "숫자 변환" },
    { id: "404", sequence: 4, title: "미니 프로젝트" },
  ]);
  expect(lessons[0].blocks?.[0]).toEqual({ id: "intro", type: "heading", level: 2, text: "변수" });
  expect(lessons[0].units?.[3].blocks[1]).toEqual({ id: "project-task", type: "practice", title: "실습", body: "이름과 나이를 입력받아 자기소개를 출력하세요." });
  expect(lessons[1]).toMatchObject({ id: "202", kind: "external", href: "https://python.example.com", sections: [] });
  expect(collections[0]).toMatchObject({ id: "601", courseId: "71", version: 2, displayOrder: 0, lessonIds: ["201"] });
});

test("수업별 교안 연결은 stable ID를 보존해 조회하고 선택 목록 전체를 교체한다", async () => {
  const requests: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: LessonRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, options });
    return response({ classId: 46007, courseId: 71, lessonIds: [201, 202] } as T);
  } };

  await expect(getClassLessonAssignment(requester, "46007")).resolves.toEqual({ classId: "46007", courseId: "71", lessonIds: ["201", "202"] });
  await expect(replaceClassLessonAssignment(requester, { classId: "46007", lessonIds: ["201", "202"] })).resolves.toEqual({ classId: "46007", courseId: "71", lessonIds: ["201", "202"] });
  expect(requests).toEqual([
    { path: "/v1/lessons/class-assignments/46007", options: { signal: undefined } },
    { path: "/v1/lessons/class-assignments/46007", options: { method: "PUT", body: { lessonIds: [201, 202] } } },
  ]);
});

test("수업별 교안 연결 응답은 잘못된 ID 계약을 거부한다", async () => {
  const requester: LessonRequester = { async request<T>(): Promise<ApiResponse<T>> {
    return response({ classId: 46007, courseId: 71, lessonIds: ["lesson-201"] } as T);
  } };
  await expect(getClassLessonAssignment(requester, "46007")).rejects.toThrow(expect.objectContaining({ path: "response.lessonIds[0]" }));
});

test("교안 전체의 실제 수업 연결은 일부 챕터 연결 상태와 version을 보존한다", async () => {
  const requests: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: LessonRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, options });
    return response({ collectionId: 601, courseId: 71, version: options?.method === "PUT" ? 4 : 3, classIds: [46007], partialClassIds: options?.method === "PUT" ? [] : [46008] } as T);
  } };

  await expect(getLessonCollectionClassAssignment(requester, "601")).resolves.toEqual({ collectionId: "601", courseId: "71", version: 3, classIds: ["46007"], partialClassIds: ["46008"] });
  await expect(replaceLessonCollectionClassAssignment(requester, { collectionId: "601", classIds: ["46007", "46008"], version: 3 })).resolves.toEqual({ collectionId: "601", courseId: "71", version: 4, classIds: ["46007"], partialClassIds: [] });
  expect(requests).toEqual([
    { path: "/v1/lesson-collections/601/class-assignments", options: { signal: undefined } },
    { path: "/v1/lesson-collections/601/class-assignments", options: { method: "PUT", body: { classIds: [46007, 46008], version: 3 } } },
  ]);
});

test("다중 언어 실행은 교안·단원·블록 식별자와 코드를 서버 실행 API에 전달한다", async () => {
  let request: { path: string; options?: ApiRequestOptions } | null = null;
  const requester: LessonRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    request = { path, options };
    return response({ ok: true, message: "완료", output: "hello\n", state: { answer: "42" } } as T);
  } };

  await expect(runLessonCode(requester, { lessonId: "201", unitId: "401", blockId: "code-1", language: "javascript", code: "console.log('hello')", input: "" })).resolves.toMatchObject({ ok: true, output: "hello\n" });
  expect(request).toEqual({ path: "/v1/lessons/201/code-runs", options: { method: "POST", body: { unitId: 401, blockId: "code-1", language: "javascript", code: "console.log('hello')", input: "" } } });
});

test("실행 환경 readiness는 지원 언어와 preview mode 및 제한값을 검증한다", async () => {
  const requester: LessonRequester = { async request<T>(): Promise<ApiResponse<T>> { return response([
    { version: "2026-09-01", language: "javascript", mode: "execution", available: true, failureCode: null, limits: { timeoutMs: 2000 } },
    { version: "2026-09-01", language: "html", mode: "preview", available: true, failureCode: null, limits: { maxCodeBytes: 65536 } },
  ] as T); } };
  await expect(getLessonCodeRuntimes(requester)).resolves.toEqual([
    { version: "2026-09-01", language: "javascript", mode: "execution", available: true, failureCode: null, limits: { timeoutMs: 2000 } },
    { version: "2026-09-01", language: "html", mode: "preview", available: true, failureCode: null, limits: { maxCodeBytes: 65536 } },
  ]);
});

test("학생 교안 진도와 제출은 숨은 정답 없이 완료 방식과 stable ID를 보존한다", async () => {
  const requests: { path: string; options?: ApiRequestOptions }[] = [];
  const progress = { lessonId: 201, units: [{ unitId: 401, sequence: 1, attemptCount: 0, finalResult: null, completedAt: null, canProceed: true, completionType: "SUBMISSION", submissionBlockIds: ["code-1"] }] };
  const submission = { submissionId: "d4ddc351-4f63-4c2c-9867-5968347a665f", unitId: 401, attemptCount: 1, executionSuccess: true, correct: true, message: "정답입니다.", output: "hello\n", submittedAt: "2026-09-10T01:00:00Z", completedAt: "2026-09-10T01:00:00Z", nextUnitAvailable: true };
  const requester: LessonRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, options });
    return response((path.endsWith("/submissions") ? submission : progress) as T);
  } };

  await expect(getLessonProgress(requester, "201")).resolves.toMatchObject({ lessonId: "201", units: [{ unitId: "401", completionType: "SUBMISSION", submissionBlockIds: ["code-1"] }] });
  await expect(submitLessonCode(requester, { lessonId: "201", unitId: "401", submissionId: submission.submissionId, blockId: "code-1", language: "python", code: "print('hello')" })).resolves.toMatchObject({ unitId: "401", correct: true });
  await expect(completeLessonUnit(requester, "201", "401")).resolves.toMatchObject({ lessonId: "201" });
  expect(requests).toEqual([
    { path: "/v1/lessons/201/progress", options: undefined },
    { path: "/v1/lessons/201/units/401/submissions", options: { method: "POST", body: { submissionId: submission.submissionId, blockId: "code-1", language: "python", code: "print('hello')" } } },
    { path: "/v1/lessons/201/units/401/completion", options: { method: "PUT" } },
  ]);
});

test("문서 교안 수정은 version과 unit/attachment ID 및 block 배열 순서를 PUT body에 보존한다", async () => {
  const lessonPage = fixture("lesson-page.json") as { content: unknown[] };
  const parsed = parseLessonDto(lessonPage.content[0]);
  let request: { path: string; options?: ApiRequestOptions } | null = null;
  const requester: LessonRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { request = { path, options }; return response(lessonPage.content[0] as T); } };
  const lesson: Lesson = {
    id: "201", courseId: "71", version: 3, unitId: "401", unitTitle: "변수와 자료형", title: "Python 변수와 자료형", course: "Python C1", level: "1개 단계",
    visibility: "학생 공개", summary: "개정", tags: ["Python"], stageIds: ["91"], classIds: ["301"], sections: [], blocks: parsed.units[0].contentBlocks ?? [],
    resources: [
      { id: "501", title: "실습실", kind: "link", href: "https://example.com/lab", visibility: "학생 공개" },
      { id: "upload-new", uploadId: "703", title: "학습지", kind: "file", fileName: "worksheet.pdf", contentType: "application/pdf", sizeBytes: 2048, visibility: "학생 공개" },
    ],
  };

  await saveLessonRecord(requester, lesson);
  expect(request).toEqual({ path: "/v1/lessons/201", options: { method: "PUT", body: {
    title: "Python 변수와 자료형", description: "개정", type: "DOCUMENT", externalUrl: null, audience: "STUDENT",
    stageIds: [91], classIds: [301], tags: ["Python"], version: 3,
    units: [{ id: 401, sequence: 1, title: "변수와 자료형", contentSchemaVersion: 1, contentBlocks: parsed.units[0].contentBlocks, attachments: [
      { id: 501, type: "LINK", name: "실습실", url: "https://example.com/lab", visibility: "STUDENT", sequence: 1 },
      { type: "FILE", name: "학습지", visibility: "STUDENT", sequence: 2, originalFileName: "worksheet.pdf", contentType: "application/pdf", sizeBytes: 2048, uploadId: 703 },
    ], gradingRules: null, answerRules: null }],
  } } });
});

test("다중 unit 문서 수정은 모든 unit의 ID, sequence, block과 attachment를 PUT body에 보존한다", async () => {
  const lessonPage = fixture("lesson-page.json") as { content: unknown[] };
  const parsed = parseLessonDto(lessonPage.content[0]);
  const lesson = mapLesson(parsed);
  let request: { path: string; options?: ApiRequestOptions } | null = null;
  const requester: LessonRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { request = { path, options }; return response(lessonPage.content[0] as T); } };

  await saveLessonRecord(requester, lesson);

  const body = (request as { options: { body: { units: Array<Record<string, unknown>> } } }).options.body;
  expect(body.units.map((unit) => ({ id: unit.id, sequence: unit.sequence, title: unit.title }))).toEqual([
    { id: 401, sequence: 1, title: "변수와 자료형" },
    { id: 402, sequence: 2, title: "문자열과 입력" },
    { id: 403, sequence: 3, title: "숫자 변환" },
    { id: 404, sequence: 4, title: "미니 프로젝트" },
  ]);
  expect(body.units.map((unit) => unit.contentBlocks)).toEqual(parsed.units.map((unit) => unit.contentBlocks));
  expect(body.units[0].attachments).toEqual([
    { id: 501, type: "LINK", name: "실습실", url: "https://example.com/lab", visibility: "STUDENT", sequence: 1 },
    { id: 502, type: "FILE", name: "교사용 답안", url: "/api/v1/lesson-attachment-files/702/content", visibility: "INSTRUCTOR", sequence: 2, originalFileName: "answer.pdf", contentType: "application/pdf", sizeBytes: 1024, uploadId: 702 },
  ]);
});

test("서명 URL 업로드는 서버 헤더만 사용하고 진행률을 전달한 뒤 완료된 uploadId를 반환한다", async () => {
  const file = new File(["test"], "lesson.pdf", { type: "application/pdf" });
  const expiresAt = "2026-08-27T12:15:00Z";
  const pending = {
    id: 701, originalFileName: file.name, contentType: file.type, sizeBytes: file.size, status: "PENDING",
    uploadUrl: "https://storage.googleapis.com/signed-object?X-Goog-Signature=secret", uploadMethod: "PUT",
    requiredHeaders: { "Content-Type": "application/pdf" }, expiresAt,
  };
  const completed = { ...pending, status: "COMPLETED", uploadUrl: null, uploadMethod: null, requiredHeaders: {} };
  const requests: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: LessonRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, options });
    return response((path.endsWith("/complete") ? completed : pending) as T);
  } };

  const original = globalThis.XMLHttpRequest;
  let uploadRequest: { method?: string; url?: string; headers: Record<string, string>; body?: Document | XMLHttpRequestBodyInit | null } | undefined;
  class FakeXmlHttpRequest {
    status = 200;
    upload = { onprogress: null as ((event: ProgressEvent) => void) | null };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    private readonly recorded = { headers: {} as Record<string, string> };
    constructor() { uploadRequest = this.recorded; }
    open(method: string, url: string) { this.recorded.method = method; this.recorded.url = url; }
    setRequestHeader(name: string, value: string) { this.recorded.headers[name] = value; }
    abort() { this.onabort?.(); }
    send(body: Document | XMLHttpRequestBodyInit | null) {
      this.recorded.body = body;
      this.upload.onprogress?.({ lengthComputable: true, loaded: 2, total: 4 } as ProgressEvent);
      this.upload.onprogress?.({ lengthComputable: true, loaded: 4, total: 4 } as ProgressEvent);
      this.onload?.();
    }
  }
  globalThis.XMLHttpRequest = FakeXmlHttpRequest as unknown as typeof XMLHttpRequest;
  const progress: number[] = [];
  try {
    await expect(uploadLessonAttachment(requester, file, { onProgress: (percent) => progress.push(percent) })).resolves.toEqual({
      uploadId: "701", originalFileName: "lesson.pdf", contentType: "application/pdf", sizeBytes: 4,
    });
  } finally {
    globalThis.XMLHttpRequest = original;
  }

  expect(uploadRequest).toEqual({
    method: "PUT", url: pending.uploadUrl, headers: { "Content-Type": "application/pdf" }, body: file,
  });
  expect(progress).toEqual([0, 50, 100]);
  expect(requests).toEqual([
    { path: "/v1/lesson-attachment-uploads", options: { method: "POST", body: { originalFileName: "lesson.pdf", contentType: "application/pdf", sizeBytes: 4 }, signal: undefined } },
    { path: "/v1/lesson-attachment-uploads/701/complete", options: { method: "POST", signal: undefined } },
  ]);
});

test("로컬 상대 업로드 URL은 인증 requester로 원본 파일을 PUT하고 진행률을 완료한다", async () => {
  const file = new File(["hello"], "notes.txt", { type: "text/plain" });
  const pending = {
    id: 703, originalFileName: file.name, contentType: file.type, sizeBytes: file.size, status: "PENDING",
    uploadUrl: "/api/v1/lesson-attachment-uploads/703/content", uploadMethod: "PUT",
    requiredHeaders: { "Content-Type": "text/plain" }, expiresAt: "2026-08-27T12:15:00Z",
  };
  const completed = { ...pending, status: "COMPLETED", uploadUrl: null, uploadMethod: null, requiredHeaders: {} };
  const requests: { path: string; options?: ApiRequestOptions }[] = [];
  const requester: LessonRequester = { async request<T>(path, options): Promise<ApiResponse<T>> {
    requests.push({ path, options });
    if (path.endsWith("/complete")) return response(completed as T);
    if (path.endsWith("/content")) return response(undefined as T);
    return response(pending as T);
  } };
  const progress: number[] = [];

  await expect(uploadLessonAttachment(requester, file, { onProgress: (percent) => progress.push(percent) })).resolves.toMatchObject({ uploadId: "703" });

  expect(requests[1]).toEqual({
    path: "/v1/lesson-attachment-uploads/703/content",
    options: { method: "PUT", headers: { "Content-Type": "text/plain" }, body: file, signal: undefined },
  });
  expect(progress).toEqual([0, 100]);
});

test("서명 URL 파일 전송은 AbortSignal로 취소하고 완료 API를 호출하지 않는다", async () => {
  const file = new File(["cancel"], "cancel.pdf", { type: "application/pdf" });
  const pending = {
    id: 704, originalFileName: file.name, contentType: file.type, sizeBytes: file.size, status: "PENDING",
    uploadUrl: "https://storage.googleapis.com/signed-object", uploadMethod: "PUT",
    requiredHeaders: { "Content-Type": "application/pdf" }, expiresAt: "2026-08-27T12:15:00Z",
  };
  let apiCalls = 0;
  const requester: LessonRequester = { async request<T>(): Promise<ApiResponse<T>> { apiCalls += 1; return response(pending as T); } };
  const controller = new AbortController();
  const original = globalThis.XMLHttpRequest;
  class CancelableXmlHttpRequest {
    status = 0;
    upload = { onprogress: null as ((event: ProgressEvent) => void) | null };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    open() { /* test double */ }
    setRequestHeader() { /* test double */ }
    abort() { this.onabort?.(); }
    send() { controller.abort(); }
  }
  globalThis.XMLHttpRequest = CancelableXmlHttpRequest as unknown as typeof XMLHttpRequest;
  try {
    await expect(uploadLessonAttachment(requester, file, { signal: controller.signal })).rejects.toMatchObject({ kind: "aborted" });
  } finally {
    globalThis.XMLHttpRequest = original;
  }
  expect(apiCalls).toBe(1);
});

test("업로드 전 파일 크기와 MIME 형식을 서버 허용 목록에 맞춰 검사한다", async () => {
  const requester: LessonRequester = { async request<T>(): Promise<ApiResponse<T>> { throw new Error("호출되면 안 됩니다."); } };
  await expect(uploadLessonAttachment(requester, new File([], "empty.pdf", { type: "application/pdf" }))).rejects.toThrow(/1바이트/);
  await expect(uploadLessonAttachment(requester, new File(["x"], "script.js", { type: "application/javascript" }))).rejects.toThrow(/지원하지 않는 파일 형식/);
});

test("컬렉션 수정은 lessonIds 순서와 collection version을 보존한다", async () => {
  const page = fixture("lesson-collection-page.json") as { content: unknown[] };
  let request: { path: string; options?: ApiRequestOptions } | null = null;
  const requester: LessonRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { request = { path, options }; return response(page.content[0] as T); } };
  await saveLessonCollection(requester, { id: "601", courseId: "71", version: 2, displayOrder: 0, title: "Python C1 기본 문법", course: "Python C1", summary: "개정", lessonIds: ["201", "202"] });
  expect(request).toEqual({ path: "/v1/lesson-collections/601", options: { method: "PUT", body: { title: "Python C1 기본 문법", summary: "개정", displayOrder: 0, lessonIds: [201, 202], version: 2 } } });
});

test("빈 문서와 다중 unit 문서는 허용하고 중복 unit 및 잘못된 schema/block은 거부한다", () => {
  const page = fixture("lesson-page.json") as { content: Record<string, unknown>[] };
  const lesson = page.content[0];
  const unit = (lesson.units as unknown[])[0];
  expect(parseLessonDto(lesson).units).toHaveLength(4);
  expect(parseLessonDto({ ...lesson, units: [] }).units).toEqual([]);
  expect(() => parseLessonDto({ ...lesson, units: [unit, unit] })).toThrow(expect.objectContaining({ expected: expect.stringMatching(/unique IDs/) }));
  expect(() => parseLessonDto({ ...lesson, units: [{ ...(unit as object), contentSchemaVersion: 2 }] })).toThrow(expect.objectContaining({ path: expect.stringMatching(/contentSchemaVersion/) }));
  expect(() => parseLessonDto({ ...lesson, units: [{ ...(unit as object), contentBlocks: [{ id: "same", type: "paragraph", text: "A" }, { id: "same", type: "paragraph", text: "B" }] }] })).toThrow(expect.objectContaining({ expected: expect.stringMatching(/unique IDs/) }));
});

test("작성 중과 업로드를 완료하지 않은 파일은 서버 저장 성공으로 축약하지 않는다", async () => {
  const requester: LessonRequester = { async request<T>(): Promise<ApiResponse<T>> { throw new Error("호출되면 안 됩니다."); } };
  const base: Lesson = { id: "new", courseId: "71", title: "초안", course: "Python C1", level: "기초", visibility: "작성 중", summary: "", tags: [], sections: [] };
  await expect(saveLessonRecord(requester, base)).rejects.toThrow(/작성 중 상태/);
  await expect(saveLessonRecord(requester, { ...base, visibility: "강사 전용", resources: [{ id: "file", title: "답안", kind: "file", fileName: "answer.pdf", visibility: "강사 전용" }] })).rejects.toThrow(/업로드를 먼저 완료/);
});


test("빈 챕터가 섞여 있어도 교안 목록과 다른 챕터 페이지를 보존한다", async () => {
  const page = fixture("lesson-page.json") as { content: Record<string, unknown>[] };
  const mixed = { ...page, content: [...page.content, { ...page.content[0], id: 999, title: "빈 챕터", units: [] }] };
  const requester: LessonRequester = { async request<T>(): Promise<ApiResponse<T>> { return response(mixed as T); } };
  const lessons = await getLessons(requester);
  expect(lessons).toHaveLength(mixed.content.length);
  expect(lessons.find((lesson) => lesson.id === "999")?.units).toEqual([]);
  expect(lessons[0].units).toHaveLength(4);
});

test("교안 채점 방식을 조회와 편집 모델에서 보존한다", () => {
  const raw = fixture("lesson-page.json").content[0];
  const rule = { blockId: "example", comparison: "CODE_LINES", tests: [{ input: "", expectedOutput: "print(1)" }] };
  raw.units[0].gradingRules = [rule];
  expect(mapLesson(parseLessonDto(raw)).units?.[0].gradingRules).toEqual([rule]);
});
