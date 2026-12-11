import { expect, test } from "@playwright/test";
import { legacyMarkdownToBlocks } from "../../src/entities/lesson/lesson-content";
import { insertMarkdownMedia, markdownMediaPosition } from "../../src/entities/lesson/markdown-media";

test("Markdown 사이에 미디어를 넣어 원문과 코드·문제 식별자를 보존한다", () => {
  const markdown = '앞 설명\n\n```python {#graded}\nprint(1)\n```\n\n:::question\n{"id":"q1","type":"question","kind":"short","prompt":"출력값?","choices":[],"required":true}\n:::\n\n끝 설명';
  const position = markdownMediaPosition(markdown, markdown.indexOf("print"));
  const result = insertMarkdownMedia(markdown, position, "701", "출력 그림");
  expect(result.markdown.replace("\n\n![출력 그림](attachment:701)", "")).toBe(markdown);
  const blocks = legacyMarkdownToBlocks(result.markdown);
  expect(blocks.map(block => block.type)).toEqual(["paragraph", "code", "media", "question", "paragraph"]);
  expect(blocks[1]).toMatchObject({ id: "graded", code: "print(1)" });
  expect(blocks[3]).toMatchObject({ id: "q1" });
  const questionPosition = markdownMediaPosition(markdown, markdown.indexOf("출력값"));
  expect(legacyMarkdownToBlocks(insertMarkdownMedia(markdown, questionPosition, "702", "답").markdown).map(block => block.type)).toEqual(["paragraph", "code", "question", "media", "paragraph"]);
});

test("앞·빈 줄·끝 위치는 선택한 글을 지우지 않고 독립된 미디어 블록을 만든다", () => {
  for (const cursor of [0, 2, 4, 8]) {
    const markdown = "앞말\n\n뒷문장";
    const result = insertMarkdownMedia(markdown, markdownMediaPosition(markdown, cursor), "701", "설명");
    expect(result.markdown).toContain("앞말"); expect(result.markdown).toContain("뒷문장");
    expect(legacyMarkdownToBlocks(result.markdown).filter(block => block.type === "media")).toHaveLength(1);
    expect(result.cursor).toBeLessThanOrEqual(result.markdown.length);
  }
  expect(legacyMarkdownToBlocks(insertMarkdownMedia("", 0, "701", "설명").markdown)[0]).toMatchObject({ type: "media" });
});

test("닫히지 않은 코드·문제 안의 미디어 삽입은 원문을 손상시키지 않도록 거절한다", () => {
  for (const markdown of ["```python\nprint(1)", "~~~python\nprint(1)", ':::question\n{"prompt":"질문"}']) {
    expect(() => markdownMediaPosition(markdown, markdown.length)).toThrow("블록을 닫은 뒤");
  }
  const markdown = '````python {#graded}\nprint("```")\n````';
  expect(markdownMediaPosition(markdown, markdown.indexOf("print"))).toBe(markdown.length);
});
