import { expect, test } from "@playwright/test";
import { blocksToRichDocument, richDocumentToBlocks } from "../../src/entities/lesson/rich-text-codec";
import { parseLessonBlock } from "../../src/entities/lesson/block-schema";
import { legacyMarkdownToBlocks, lessonBlocksToMarkdown } from "../../src/entities/lesson/lesson-content";
import { lessonInlinePlainText } from "../../src/entities/lesson/inline-format";
import type { LessonContentBlock } from "../../src/entities/models";

const blocks: LessonContentBlock[] = [
  { id: "title", type: "heading", level: 2, text: "함께 읽어요", align: "center" },
  { id: "body", type: "paragraph", text: "**굵게** *기울임* [size=23][color=blue]파란 글자[/color][/size] \\*원문\\* <img src=x>" },
  { id: "table", type: "table", rows: [["이름", "값"], ["**점수**", "100"]], header: true },
  { id: "line", type: "divider" },
  { id: "image", type: "media", uploadId: "701", alt: "", widthPercent: 60, crop: { x: 10, y: 20, width: 80, height: 60 } },
  { id: "box", type: "callout", title: "기억하기", body: "한 줄\n다음 줄", tone: "tip" },
  { id: "list", type: "list", style: "ordered", items: ["첫째", "둘째"] },
  { id: "code", type: "code", language: "python", purpose: "example", code: "print('안녕')" },
];
test("문서·Markdown 왕복에서 정렬, 표, 자르기와 기존 서식을 보존한다", () => {
  const restored = richDocumentToBlocks(blocksToRichDocument(blocks));
  expect(restored).toEqual(blocks);
  expect(lessonInlinePlainText((restored[1] as { text: string }).text)).toContain("*원문* <img src=x>");
  const markdown = lessonBlocksToMarkdown(blocks);
  const result = legacyMarkdownToBlocks(markdown, "roundtrip");
  expect(result.filter(block => ["table", "divider", "media"].includes(block.type))).toEqual(blocks.filter(block => ["table", "divider", "media"].includes(block.type)));
  expect(result.find(block => block.type === "heading")).toMatchObject({ align: "center", text: "함께 읽어요" });
});
test("잘못된 표·자르기·정렬과 긴 탭 이름은 안전한 계약 경계에서 거부한다", () => {
  for (const block of [
    { ...blocks[2], rows: [["a"], ["b", "c"]] },
    { ...blocks[4], crop: { x: 90, y: 0, width: 20, height: 100 } },
    { ...blocks[0], align: "justify" },
    { ...blocks[7], tabTitle: "가".repeat(81) },
  ]) expect(() => parseLessonBlock(block)).toThrow();
});
test("새 문제의 빈 내용과 빈 탭 이름을 유지한다", () => {
  expect(parseLessonBlock({ id: "q", type: "question", kind: "choice", prompt: "", choices: ["", ""], required: false, tabTitle: "" })).toMatchObject({ prompt: "", choices: ["", ""], tabTitle: "" });
});


test("알려진 저장 실패 이유만 표시하고 다른 서버 상세는 노출하지 않는다", async () => {
  const { rethrowLessonError } = await import("../../src/entities/lesson/api/lesson-errors");
  const { ApiError } = await import("../../src/shared/api/api-error");
  const error = (code: string, message: string) => new ApiError({ kind: "validation", status: 400, message: "입력 내용을 확인해 주세요.", details: { code, message } });
  expect(() => rethrowLessonError(error("CONTENT_BLOCKS_INVALID", "표는 1~100행과 머리글 설정이 필요합니다."))).toThrow("표는 1~100행과 머리글 설정이 필요합니다.");
  expect(() => rethrowLessonError(error("CONTENT_BLOCKS_INVALID", "private server detail"))).toThrow("입력 내용을 확인해 주세요.");
  expect(() => rethrowLessonError(error("CONTENT_BLOCKS_INVALID", "<script>unsafe</script>"))).toThrow("입력 내용을 확인해 주세요.");
  expect(() => rethrowLessonError(error("LESSON_QUESTION_NOT_READY", "internal"))).toThrow("아직 준비 중인 문제입니다.");
});
