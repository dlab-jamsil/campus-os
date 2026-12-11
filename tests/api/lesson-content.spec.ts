import { expect, test } from "@playwright/test";
import { getLessonBlocks, getLessonUnitBlocks, legacyMarkdownToBlocks, legacySectionsToBlocks, lessonBlocksToMarkdown } from "../../src/entities/lesson/lesson-content";

test("기존 section 교안은 제목부터 실습까지 순서를 보존해 블록으로 읽는다", () => {
  const blocks = legacySectionsToBlocks([{
    id: "intro",
    title: "반복문 시작",
    body: "같은 일을 여러 번 실행합니다.",
    bullets: ["for를 읽습니다.", "range를 사용합니다."],
    code: "for number in range(3):\n    print(number)",
    output: "0\n1\n2",
    practice: "5번 반복하도록 바꿔보세요.",
  }]);

  expect(blocks.map((block) => block.type)).toEqual(["heading", "paragraph", "list", "code", "output", "practice"]);
  expect(blocks.every((block) => block.id.startsWith("intro-"))).toBe(true);
});

test("native block 교안은 legacy section보다 우선하며 stable ID를 그대로 보존한다", () => {
  const nativeBlocks = [{ id: "stable-block-id", type: "paragraph" as const, text: "새 문서 모델" }];
  expect(getLessonBlocks({ blocks: nativeBlocks, sections: [{ id: "legacy", title: "이전", body: "이전 내용" }] })).toBe(nativeBlocks);
});

test("unit의 빈 native block 배열과 legacy content를 구분한다", () => {
  expect(getLessonUnitBlocks({ id: "401", contentSchemaVersion: 1, blocks: [], legacyContent: "이전 본문" })).toEqual([]);
  expect(getLessonUnitBlocks({ id: "402", blocks: [], legacyContent: "이전 본문" })).toEqual([
    { id: "legacy-402-0", type: "paragraph", text: "이전 본문" },
  ]);
});

test("기존 Markdown 본문은 제목, 목록, 코드와 안내 블록으로 안전하게 변환한다", () => {
  const blocks = legacyMarkdownToBlocks(`## 변수와 출력

변수는 **값에 붙인 이름**입니다. \`print()\`로 확인합니다.

1. 값을 저장합니다.
2. 결과를 예측합니다.

\`\`\`python
name = "민준"
print(name)
\`\`\`

> 실행 전에 결과를 먼저 적어 보세요.`);

  expect(blocks).toEqual([
    { id: "legacy-0", type: "heading", level: 2, text: "변수와 출력" },
    { id: "legacy-1", type: "paragraph", text: "변수는 **값에 붙인 이름**입니다. `print()`로 확인합니다." },
    { id: "legacy-2", type: "list", style: "ordered", items: ["값을 저장합니다.", "결과를 예측합니다."] },
    { id: "legacy-3", type: "code", language: "python", code: "name = \"민준\"\nprint(name)" },
    { id: "legacy-4", type: "callout", tone: "tip", title: "참고", body: "실행 전에 결과를 먼저 적어 보세요." },
  ]);
});

test("AI Markdown의 안내·실습·출력 표기를 편집 블록으로 변환한다", () => {
  const blocks = legacyMarkdownToBlocks(`# Python 시작

> [!NOTE] 핵심
> 변수명은 의미가 드러나게 작성합니다.

> [!PRACTICE] 직접 해보기
> 이름과 나이를 출력하세요.

> [!OUTPUT]
> 홍길동 14`);

  expect(blocks).toEqual([
    { id: "legacy-0", type: "heading", level: 2, text: "Python 시작" },
    { id: "legacy-1", type: "callout", tone: "info", title: "핵심", body: "변수명은 의미가 드러나게 작성합니다." },
    { id: "legacy-2", type: "practice", title: "직접 해보기", body: "이름과 나이를 출력하세요." },
    { id: "legacy-3", type: "output", text: "홍길동 14" },
  ]);
});

test("모든 native 블록을 다시 편집 가능한 Markdown으로 왕복한다", () => {
  const source = legacySectionsToBlocks([{
    id: "roundtrip",
    title: "조건문",
    body: "조건에 따라 코드를 실행합니다.",
    bullets: ["if를 작성합니다.", "결과를 확인합니다."],
    code: "if score >= 80:\n    print(\"통과\")",
    output: "통과",
    practice: "기준 점수를 바꿔보세요.",
  }]);
  const markdown = lessonBlocksToMarkdown(source);
  const restored = legacyMarkdownToBlocks(markdown);

  expect(restored.map(({ id: _id, ...block }) => block)).toEqual(source.map(({ id: _id, ...block }) => block));
});


test("본문 앞에 내용을 추가해도 Markdown의 채점 코드 ID와 미디어 참조를 보존한다", () => {
  const blocks: LessonContentBlock[] = [{ id: "graded-code", type: "code", language: "python", code: "print(input())" }, { id: "media-1", type: "media", uploadId: "120", alt: "입력과 출력 설명" }];
  const markdown = lessonBlocksToMarkdown(blocks);
  const restored = legacyMarkdownToBlocks(`## 새 설명\n\n${markdown}`);
  expect(restored.find((block) => block.type === "code")).toEqual(blocks[0]);
  expect(restored.find((block) => block.type === "media")).toMatchObject({ type: "media", uploadId: "120", alt: "입력과 출력 설명" });
  expect(legacyMarkdownToBlocks('![위험](javascript:alert(1))').every((block) => block.type !== "media")).toBe(true);
});


test("같은 페이지에서 만든 코드 앞에 새 제목을 넣어도 블록 ID가 충돌하지 않는다", () => {
  const original = legacyMarkdownToBlocks("```python\nprint(1)\n```", "page-7");
  const restored = legacyMarkdownToBlocks(`## 새 제목\n\n${lessonBlocksToMarkdown(original)}`, "page-7");
  expect(new Set(restored.map((block) => block.id)).size).toBe(restored.length);
  expect(restored.find((block) => block.type === "code")?.id).toBe(original[0].id);
});
