import { expect, test } from "@playwright/test";
import { convertLessonBlock } from "../../src/entities/lesson/block-conversion";
import type { LessonContentBlock } from "../../src/entities/models";

test("본문·코드·목록 전환은 식별자와 여러 줄 내용을 보존한다", () => {
  const source: LessonContentBlock = { id: "authored", type: "paragraph", text: "첫 줄\n\n마지막 줄" };
  const code = convertLessonBlock(source, "code");
  const list = convertLessonBlock(code, "list");
  expect(convertLessonBlock(list, "paragraph")).toEqual(source);
  expect(code).toMatchObject({ id: "authored", language: "python", code: source.text });
});

test("문제에서 본문으로 바꿀 때 질문과 선택지를 보존하며 정답을 만들어내지 않는다", () => {
  const question: LessonContentBlock = { id: "q", type: "question", kind: "choice", prompt: "출력 함수는?", choices: ["print", "input"], required: true };
  expect(convertLessonBlock(question, "paragraph")).toEqual({ id: "q", type: "paragraph", text: "출력 함수는?\nprint\ninput" });
  expect(convertLessonBlock({ id: "p", type: "paragraph", text: "이유를 설명하세요" }, "question")).toEqual({ id: "p", type: "question", kind: "essay", prompt: "이유를 설명하세요", choices: [], required: true });
  expect(convertLessonBlock(question, "question")).toBe(question);
});

test("복합 블록과 미디어는 작성한 제목·본문·설명을 보존한다", () => {
  expect(convertLessonBlock({ id: "a", type: "callout", title: "주의", body: "입력을 확인하세요", tone: "warning" }, "paragraph")).toMatchObject({ id: "a", text: "주의\n입력을 확인하세요" });
  expect(convertLessonBlock({ id: "m", type: "media", uploadId: "701", alt: "실행 순서" }, "paragraph")).toEqual({ id: "m", type: "paragraph", text: "실행 순서" });
});
