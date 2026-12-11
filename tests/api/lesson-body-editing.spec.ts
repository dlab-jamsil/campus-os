import { expect, test } from "@playwright/test";
import type { LessonUnit } from "../../src/entities/models";
import { lessonBodyMarkdown, parseLessonBodyMarkdown, replaceLessonBody } from "../../src/entities/lesson/exercises";

const unit = (): LessonUnit => ({ id: "401", sequence: 1, title: "본문과 문제", contentSchemaVersion: 1, resources: [], blocks: [
  { id: "body", type: "paragraph", text: "원래 설명" },
  { id: "question", type: "question", kind: "short", prompt: "답은?", choices: [], required: false, tabTitle: "생각하기" },
  { id: "coding", type: "code", language: "python", code: "print(2)", tabTitle: "실행하기" },
], answerRules: [{ blockId: "question", acceptedAnswers: ["2"], caseSensitive: false }], gradingRules: [{ blockId: "coding", tests: [{ input: "", expectedOutput: "2" }] }] });

test("본문을 모두 지워도 문제·코드·탭 이름·비공개 정답을 보존한다", () => {
  const original = unit();
  expect(lessonBodyMarkdown(original)).toBe("원래 설명");
  const changed = replaceLessonBody(original, []);
  expect(changed.blocks).toEqual(original.blocks.slice(1));
  expect(changed.answerRules).toEqual(original.answerRules);
  expect(changed.gradingRules).toEqual(original.gradingRules);
});

test("본문 Markdown의 새 코드는 예시이며 기존 실습 식별자는 같은 실습을 갱신한다", () => {
  const original = unit();
  const incoming = parseLessonBodyMarkdown("```python\nprint('본문 예시')\n```\n\n```python {#coding}\nprint(3)\n```", "draft", original);
  const changed = replaceLessonBody(original, incoming);
  expect(changed.blocks[0]).toMatchObject({ type: "code", purpose: "example", code: "print('본문 예시')" });
  expect(changed.blocks.filter(block => block.id === "coding")).toEqual([expect.objectContaining({ code: "print(3)", purpose: "practice", tabTitle: "실행하기" })]);
  expect(changed.gradingRules).toEqual(original.gradingRules);
  expect(changed.answerRules).toEqual(original.answerRules);
});

test("명시적 본문 예시 전환과 서술형 변경은 해당 정답 연결만 해제한다", () => {
  const original = unit();
  const changed = replaceLessonBody(original, [{ id: "coding", type: "code", purpose: "example", language: "python", code: "print(2)" }]);
  expect(changed.blocks.filter(block => block.id === "coding")).toHaveLength(1);
  expect(changed.gradingRules).toEqual([]);
  expect(changed.answerRules).toEqual(original.answerRules);
  const essay = replaceLessonBody(original, [{ id: "question", type: "question", kind: "essay", prompt: "설명하기", choices: [], required: false }]);
  expect(essay.answerRules).toEqual([]);
  expect(essay.gradingRules).toEqual(original.gradingRules);
});

test("본문에서 자동 생성하는 ID는 기존 문제와 실습을 덮어쓰지 않는다", () => {
  const original = unit();
  original.blocks[1].id = "draft-0";
  original.blocks[2].id = "draft-1";
  original.answerRules![0].blockId = "draft-0";
  original.gradingRules![0].blockId = "draft-1";
  const incoming = parseLessonBodyMarkdown("새로운 설명\n\n```python\nprint('새 본문 예시')\n```", "draft", original);
  const changed = replaceLessonBody(original, incoming);
  expect(changed.blocks.slice(0, 2)).toMatchObject([{ type: "paragraph", text: "새로운 설명" }, { type: "code", purpose: "example" }]);
  expect(changed.blocks.slice(2)).toEqual(original.blocks.slice(1));
  expect(new Set(changed.blocks.map(block => block.id)).size).toBe(changed.blocks.length);
  expect(changed.answerRules).toEqual(original.answerRules);
  expect(changed.gradingRules).toEqual(original.gradingRules);
});
