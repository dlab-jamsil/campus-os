import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { LessonContentBlock } from "../../src/entities/models";
import { legacyMarkdownToBlocks, lessonBlocksToMarkdown } from "../../src/entities/lesson/lesson-content";
import { isLessonPracticeCode } from "../../src/entities/lesson/code-purpose";
import { parseLessonDto } from "../../src/entities/lesson/api/lesson-material-dto";

const codes: LessonContentBlock[] = [
  { id: "page-1", type: "code", language: "python", code: "print(1)", purpose: "example" },
  { id: "practice-1", type: "code", language: "python", code: "print(input())", purpose: "practice" },
  { id: "legacy-1", type: "code", language: "python", code: "print(3)" },
];
test("Markdown 왕복은 예시·실습 용도와 기존 코드 ID를 보존한다", () => {
  const restored = legacyMarkdownToBlocks(`## 새 제목\n\n${lessonBlocksToMarkdown(codes)}`, "page");
  expect(restored.filter(block => block.type === "code")).toEqual(codes);
  expect(new Set(restored.map(block => block.id)).size).toBe(restored.length);
  expect(restored.filter(isLessonPracticeCode).map(block => block.id)).toEqual(["practice-1", "legacy-1"]);
});
test("서버 응답의 코드 용도를 보존하고 알 수 없는 값은 거부한다", () => {
  const dto = JSON.parse(readFileSync(new URL("./fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
  dto.units[0].contentBlocks = codes;
  expect(parseLessonDto(dto).units[0].contentBlocks).toEqual(codes);
  dto.units[0].contentBlocks = [{ ...codes[0], purpose: "unexpected" }];
  expect(() => parseLessonDto(dto)).toThrow();
  dto.units[0].contentBlocks = [{ ...codes[0], purpose: null }];
  expect(() => parseLessonDto(dto)).toThrow();
});
