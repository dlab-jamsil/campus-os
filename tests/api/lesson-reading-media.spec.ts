import { expect, test } from "@playwright/test";
import type { LessonResource, LessonUnit } from "../../src/entities/models";
import { getLessonReadingBlocks, isInlineLessonResource } from "../../src/entities/lesson/reading-media";
const resource = (uploadId: string, contentType = "image/png", visibility: LessonResource["visibility"] = "학생 공개"): LessonResource => ({ id: `file-${uploadId}`, uploadId, kind: "file", title: `자료 ${uploadId}`, contentType, visibility });
const unit: LessonUnit = { id: "401", sequence: 1, title: "수업", contentSchemaVersion: 1, blocks: [{ id: "p", type: "paragraph", text: "설명" }, { id: "positioned", type: "media", uploadId: "1", alt: "본문 이미지" }], resources: [resource("1"), resource("2", "video/webm"), resource("2", "video/webm")] };
test("기존 미디어 첨부는 본문 끝에 표시하고 배치된 자료와 중복하지 않는다", () => {
  expect(getLessonReadingBlocks(unit)).toEqual([...unit.blocks, { id: "attachment-2", type: "media", uploadId: "2", alt: "자료 2" }]);
  expect(unit.blocks).toHaveLength(2);
});
test("비공개 또는 공개 첨부에 없는 본문 미디어는 학생 보기에서 제외한다", () => {
  expect(getLessonReadingBlocks({ ...unit, resources: [resource("1", "image/png", "강사 전용")] })).toEqual([unit.blocks[0]]);
  expect(getLessonReadingBlocks({ ...unit, resources: [] })).toEqual([unit.blocks[0]]);
  expect(isInlineLessonResource(resource("3", "application/pdf"))).toBe(false);
});
test("기존 글 블록 식별자와 첨부 미디어 식별자가 충돌하지 않는다", () => {
  const blocks = getLessonReadingBlocks({ ...unit, blocks: [{ id: "attachment-2", type: "paragraph", text: "설명" }], resources: [resource("2")] });
  expect(new Set(blocks.map(block => block.id)).size).toBe(2);
});
