import type { LessonContentBlock } from "../models";

export type TextBlockType = Exclude<LessonContentBlock["type"], "media">;
function blockText(block: LessonContentBlock): string {
  switch (block.type) {
    case "divider": return "";
    case "table": return block.rows.map(row => row.join(" · ")).join("\n");
    case "question": return [block.prompt, ...block.choices].filter(Boolean).join("\n");
    case "media": return block.alt;
    case "code": return block.code;
    case "list": return block.items.join("\n");
    case "practice": case "callout": return [block.title, block.body].filter(Boolean).join("\n");
    default: return block.text;
  }
}
/** Stable IDs and authored text survive a type change; type-specific rules are handled by the editor. */
export function convertLessonBlock(block: LessonContentBlock, type: TextBlockType): LessonContentBlock {
  if (block.type === type) return block;
  const text = blockText(block); const id = block.id;
  switch (type) {
    case "divider": return { id, type };
    case "table": return { id, type, rows: [[text]], header: false };
    case "heading": return { id, type, level: 2, text };
    case "paragraph": case "output": return { id, type, text };
    case "code": return { id, type, language: "python", code: text };
    case "list": return { id, type, style: "unordered", items: text.split("\n") };
    case "question": return { id, type, kind: "essay", prompt: text, choices: [], required: true };
    case "practice": return { id, type, title: "실습", body: text };
    case "callout": return { id, type, title: "참고", body: text, tone: "info" };
  }
}
