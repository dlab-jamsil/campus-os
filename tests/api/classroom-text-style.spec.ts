import { expect, test } from "@playwright/test";
import {
  blocksToRichDocument,
  richDocumentToBlocks,
} from "../../src/entities/lesson/rich-text-codec";
import { parseLessonInline } from "../../src/entities/lesson/inline-format";
import type { LessonContentBlock } from "../../src/entities/models";

test("수업 서식·링크·마커와 IDLE 표시를 재편집해도 보존한다", () => {
  const text =
    "[u]밑줄[/u] [key]Ctrl[/key] [badge]이론[/badge] [sup]2[/sup] [sub]n[/sub] [font=serif]명조[/font] [highlight=#ffee00]중요[/highlight] [ink=#112233]색[/ink] [link=https%3A%2F%2Fexample.com%2F]교재[/link]";
  const blocks: LessonContentBlock[] = [
    { id: "p", type: "paragraph", text },
    {
      id: "c",
      type: "code",
      purpose: "example",
      language: "python",
      presentation: "idle",
      code: "print(1)",
    },
  ];
  expect(richDocumentToBlocks(blocksToRichDocument(blocks))).toEqual(blocks);
  expect(
    parseLessonInline("[link=javascript%3Aalert(1)]X[/link]").some(
      (n) => n.type === "decoration",
    ),
  ).toBe(false);
});
