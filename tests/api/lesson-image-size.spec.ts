import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { Lesson, LessonContentBlock } from "../../src/entities/models";
import { parseLessonDto } from "../../src/entities/lesson/api/lesson-material-dto";
import { legacyMarkdownToBlocks, lessonBlocksToMarkdown } from "../../src/entities/lesson/lesson-content";
import { planLessonMarkdownExport } from "../../src/entities/lesson/markdown-export";
import { validateLesson } from "../../src/entities/lesson/lesson-validation";
import { WireContractError } from "../../src/shared/api/wire-contract";

const media = { id: "m", type: "media", uploadId: "701", alt: "" } as const;
const draft = (block: LessonContentBlock): Lesson => ({ id: "201", title: "챕터", summary: "", kind: "document", units: [{ title: "페이지", sequence: 1, blocks: [block], contentSchemaVersion: 1, resources: [{ id: "1", kind: "file", title: "자료", fileName: "flow.png", contentType: "image/png", uploadId: "701", visibility: "학생 공개" }] }] } as Lesson);
const dto = (block: unknown) => {
  const lesson = JSON.parse(readFileSync(new URL("./fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
  lesson.units[0].contentBlocks = [block];
  return lesson;
};

test("설명 없는 이미지와 기존 크기는 유효하며 Markdown·API에서 보존한다", () => {
  for (const widthPercent of [undefined, 20, 60, 100]) {
    const block = { ...media, ...(widthPercent === undefined ? {} : { widthPercent }) };
    expect(validateLesson(draft(block))).toEqual([]);
    expect(parseLessonDto(dto(block)).units[0].contentBlocks![0]).toEqual(block);
    const markdown = lessonBlocksToMarkdown([block]);
    const restored = legacyMarkdownToBlocks(markdown)[0];
    expect(restored).toMatchObject({ type: "media", alt: "", uploadId: "701" });
    expect(restored.type === "media" && (restored.widthPercent ?? 100)).toBe(widthPercent ?? 100);
    if (widthPercent === undefined || widthPercent === 100) expect(markdown).toBe("![](attachment:701)");
  }
});

test("잘못된 이미지 크기를 API에서 거절하고 Markdown에서는 일반 텍스트로 남긴다", () => {
  for (const width of [null, 0, 19, 101, 50.5, "60", true, {}]) expect(() => parseLessonDto(dto({ ...media, widthPercent: width }))).toThrow(WireContractError);
  for (const width of ["19", "101", "50.5", "-20", "auto"]) expect(legacyMarkdownToBlocks(`![](attachment:701) {width=${width}%}`)[0].type).toBe("paragraph");
  expect(validateLesson(draft({ ...media, widthPercent: 101 }))[0].key).toBe("unit.0.block.m.widthPercent");
});

test("설명은 선택이어도 잘못된 파일 연결과 너무 긴 설명은 거절한다", () => {
  expect(validateLesson(draft({ ...media, alt: " " }))).toEqual([]);
  expect(validateLesson(draft({ ...media, alt: "x".repeat(100001) }))[0].key).toBe("unit.0.block.m.alt");
  expect(validateLesson(draft({ ...media, uploadId: "999" }))[0].message).toContain("연결된 파일이 없습니다");
});

test("ZIP Markdown은 빈 이미지 설명과 크기 설정을 유지한다", () => {
  expect(planLessonMarkdownExport([draft({ ...media, widthPercent: 60 })]).documents[0].text).toContain("![](assets/701-flow.png) {width=60%}");
});
