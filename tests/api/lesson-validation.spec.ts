import { WireContractError } from "../../src/shared/api/wire-contract";
import { ApiError } from "../../src/shared/api/api-error";
import { runAsyncAction } from "../../src/shared/lib/async-action";
import { expect, test } from "@playwright/test";
import type { Lesson, LessonContentBlock } from "../../src/entities/models";
import { legacyMarkdownToBlocks } from "../../src/entities/lesson/lesson-content";
import { validateLesson } from "../../src/entities/lesson/lesson-validation";
import { createCommandFeedback } from "../../src/shared/lib/command-feedback";
const lesson = (blocks: LessonContentBlock[] = []): Lesson => ({ id: "201", title: "챕터", summary: "", kind: "document", units: [{ title: "페이지", sequence: 1, blocks, resources: [], contentSchemaVersion: 1 }] } as Lesson);

test("빈 제목·본문·목록·문제·보기·정답·코드를 미완성 초안으로 허용한다", () => {
  const draft = lesson([
    { id: "h", type: "heading", text: "", level: 2 },
    { id: "p", type: "paragraph", text: " \n " },
    { id: "list", type: "list", style: "ordered", items: ["a", ""] },
    { id: "empty-list", type: "list", style: "unordered", items: [] },
    { id: "q", type: "question", kind: "choice", choices: ["", ""], prompt: "", required: false },
    { id: "short", type: "question", kind: "short", choices: [], prompt: "", required: false },
    { id: "c", type: "code", code: "", language: "python", purpose: "practice" },
    { id: "out", type: "output", text: "" },
    { id: "callout", type: "callout", title: "", body: "", tone: "info" },
  ]);
  draft.title = ""; draft.units![0].title = "";
  draft.units![0].gradingRules = [{ blockId: "c", tests: [] }];
  expect(validateLesson(draft)).toEqual([]);
  draft.units![0].gradingRules = [{ blockId: "c", tests: [{ input: "", expectedOutput: "" }] }];
  draft.units![0].answerRules = [{ blockId: "q", acceptedAnswers: ["이전 보기"], caseSensitive: false }, { blockId: "short", acceptedAnswers: [""], caseSensitive: false }];
  expect(validateLesson(draft)).toEqual([]);
});

test("가져올 초안의 길이·개수 제한과 미디어 연결 오류는 안내한다", () => {
  const draft = lesson([
    { id: "list", type: "list", style: "ordered", items: ["x".repeat(5001)] },
    { id: "q", type: "question", kind: "choice", choices: ["x".repeat(1001)], prompt: "x".repeat(10001), required: false },
    { id: "m", type: "media", uploadId: "123", alt: "" },
    { id: "code", type: "code", code: "x".repeat(100001), language: "python", purpose: "practice" },
  ]);
  draft.units![0].answerRules = [{ blockId: "q", acceptedAnswers: ["x".repeat(1001)], caseSensitive: false }];
  expect(validateLesson(draft).map(issue => [issue.key, issue.tab])).toEqual(expect.arrayContaining([
    ["unit.0.block.list.items", "content"], ["unit.0.block.q.prompt", "content"], ["unit.0.block.q.choices", "content"],
    ["unit.0.block.q.answers", "grading"], ["unit.0.block.m.alt", "content"], ["unit.0.block.code.code", "practice"],
  ]));
});

test("다른 페이지의 길이 제한과 연결이 끊긴 규칙을 저장 전에 찾는다", () => {
  const draft = lesson(); draft.units!.push({ sequence: 2, title: "x".repeat(151), blocks: [{ id: "p", type: "paragraph", text: "x".repeat(100001) }], resources: [], gradingRules: [{ blockId: "lost", tests: [] }] });
  expect(validateLesson(draft).map(issue => issue.key)).toEqual(expect.arrayContaining(["unit.1.title", "unit.1.block.p.text", "unit.1.grading"]));
});

test("새 시도는 지난 오류만 지우며 화면이 닫힌 뒤 도착한 실패는 다시 표시하지 않는다", () => {
  const feedback = createCommandFeedback(); const first = Symbol(); const second = Symbol();
  const generation = feedback.generation(); const error = new Error("fail");
  feedback.fail(first, generation, error); expect(feedback.get(first)).toBe(error);
  feedback.clear(); expect(feedback.get(first)).toBeNull();
  feedback.fail(second, generation, error); expect(feedback.get(second)).toBe(error);
  feedback.handled(error); expect(feedback.get(second)).toBeNull();
  feedback.reset(); feedback.fail(first, generation, error);
  expect(feedback.get(first)).toBeNull(); expect(feedback.get(second)).toBeNull();
});


test("Markdown 문제의 잘못된 선택지는 원문으로 보존하며 저장 검사를 깨뜨리지 않는다", () => {
  const source = ':::question\n{"id":"q","type":"question","kind":"choice","prompt":"문제","choices":[1,2],"required":true}\n:::';
  const blocks = legacyMarkdownToBlocks(source);
  expect(blocks.some(block => block.type === "question")).toBe(false);
  expect(() => validateLesson(lesson(blocks))).not.toThrow();
});


test("사용자가 취소한 요청은 오류 알림을 만들지 않는다", async () => {
  const messages: string[] = [];
  expect(await runAsyncAction(async () => { throw new ApiError({ kind: "aborted", message: "취소" }); }, message => messages.push(message))).toBe(false);
  expect(messages).toEqual([]);
});


test("응답 형식 문제는 내부 진단 정보를 보존하고 사용자 안내에서 필드명을 숨긴다", () => {
  const error = new WireContractError("response.privateField", "integer");
  expect(error).toMatchObject({ path: "response.privateField", expected: "integer" });
  expect(error.message).toBe("처리 결과를 확인하지 못했어요. 잠시 후 다시 확인해 주세요.");
});
