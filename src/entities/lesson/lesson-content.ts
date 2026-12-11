import { parseLessonBlock } from "./block-schema";
import { parseLessonQuestion } from "./question-images";
import type { LegacyLessonSection, Lesson, LessonCodeLanguage, LessonContentBlock, LessonUnit } from "../models";
import { closesMarkdownFence, markdownFence } from "./markdown-fence";

import { isLessonImageWidth, lessonImageWidthSuffix } from "./media-size";

export const lessonContentSchemaVersion = 1 as const;

export function getLessonBlocks(lesson: Pick<Lesson, "blocks" | "sections">): LessonContentBlock[] {
  return lesson.blocks ?? legacySectionsToBlocks(lesson.sections);
}

export function getLessonUnitBlocks(unit: Pick<LessonUnit, "blocks" | "contentSchemaVersion" | "legacyContent" | "id">): LessonContentBlock[] {
  if (unit.contentSchemaVersion === 1 || !unit.legacyContent) return unit.blocks;
  return legacyMarkdownToBlocks(unit.legacyContent, `legacy-${unit.id ?? "unit"}`);
}

const startsMarkdownBlock = (line: string) => Boolean(markdownFence(line)) || /^(?::::(?:question|block)|!\[|#{1,6}\s|>\s?|[-*]\s+|\d+\.\s+|---\s*$)/.test(line);
const inlineText = (value: string) => value
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)");
const codeLanguages = new Set<LessonCodeLanguage>(["python", "javascript", "typescript", "html", "css", "text"]);

export function legacyMarkdownToBlocks(markdown: string, idPrefix = "legacy", reservedBlockIds: readonly string[] = []): LessonContentBlock[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: LessonContentBlock[] = [];
  const reservedIds = new Set([...reservedBlockIds, ...lines.flatMap((line) => {
    const match = markdownFence(line)?.info.match(/^\w+\s+\{#([A-Za-z0-9._:-]{1,100})\}(?:\s+(?:example|practice))?$/);
    if (match) return [match[1]];
    try { const question = JSON.parse(line); return ["question", "table", "divider", "media", "heading", "paragraph", "list", "code", "output", "practice", "callout"].includes(question.type) && typeof question.id === "string" ? [question.id] : []; } catch { return []; }
  })]);
  let index = 0;
  const id = () => { let value = `${idPrefix}-${index++}`; while (reservedIds.has(value)) value = `${idPrefix}-${index++}`; return value; };

  for (let cursor = 0; cursor < lines.length;) {
    const line = lines[cursor].trimEnd();
    if (!line.trim()) { cursor += 1; continue; }
    if (/^---\s*$/.test(line)) { blocks.push({ id: id(), type: "divider" }); cursor += 1; continue; }
    if (line === ":::block") {
      const end = lines.indexOf(":::", cursor + 1);
      if (end > cursor) {
        try { blocks.push(parseLessonBlock(JSON.parse(lines.slice(cursor + 1, end).join("\n")))); cursor = end + 1; continue; } catch { /* Preserve invalid source as text. */ }
      }
    }

    if (line === ":::question") {
      const end = lines.indexOf(":::", cursor + 1);
      if (end > cursor) {
        try { const question = parseLessonQuestion(JSON.parse(lines.slice(cursor + 1, end).join("\n"))); if (question) { blocks.push(question); cursor = end + 1; continue; } } catch { /* Keep invalid syntax visible as text. */ }
      }
    }
    const media = line.match(/^!\[([^\]]*)\]\(attachment:([1-9][0-9]{0,17})\)(?: \{width=(\d{1,3})%\})?$/);
    if (media && (media[3] === undefined || isLessonImageWidth(Number(media[3])))) { blocks.push({ id: id(), type: "media", alt: media[1], uploadId: media[2], ...(media[3] === undefined ? {} : { widthPercent: Number(media[3]) }) }); cursor += 1; continue; }
    const fence = markdownFence(line);
    if (fence) {
      const code: string[] = [];
      cursor += 1;
      while (cursor < lines.length && !closesMarkdownFence(lines[cursor], fence)) code.push(lines[cursor++]);
      if (cursor < lines.length) cursor += 1;
      const info = fence.info.match(/^(\w+)(?:\s+\{#([A-Za-z0-9._:-]{1,100})\})?(?:\s+(example|practice))?$/);
      const requestedLanguage = (info?.[1] ?? "text").toLowerCase() as LessonCodeLanguage;
      const generatedId = id();
      blocks.push({ id: info?.[2] ?? generatedId, type: "code", language: codeLanguages.has(requestedLanguage) ? requestedLanguage : "text", code: code.join("\n"), ...(info?.[3] ? { purpose: info[3] as "example" | "practice" } : {}) });
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      blocks.push({ id: id(), type: "heading", level: heading[1].length <= 2 ? 2 : 3, text: inlineText(heading[2].trim()) });
      cursor += 1;
      continue;
    }

    if (/^>\s?/.test(line)) {
      const body: string[] = [];
      while (cursor < lines.length && /^>\s?/.test(lines[cursor])) body.push(lines[cursor++].replace(/^>\s?/, ""));
      const marker = body[0]?.match(/^\[!(NOTE|INFO|TIP|WARNING|CAUTION|PRACTICE|OUTPUT)](?:\s+(.+))?$/i);
      if (marker) {
        const markerType = marker[1].toUpperCase();
        const markerTitle = inlineText(marker[2]?.trim() ?? "");
        const markerBody = inlineText(body.slice(1).join("\n").trim());
        if (markerType === "PRACTICE") blocks.push({ id: id(), type: "practice", title: markerTitle || "실습", body: markerBody });
        else if (markerType === "OUTPUT") blocks.push({ id: id(), type: "output", text: body.slice(1).join("\n").trim() });
        else blocks.push({ id: id(), type: "callout", tone: markerType === "TIP" ? "tip" : markerType === "WARNING" || markerType === "CAUTION" ? "warning" : "info", title: markerTitle || (markerType === "TIP" ? "팁" : markerType === "WARNING" || markerType === "CAUTION" ? "주의" : "참고"), body: markerBody });
      } else {
        blocks.push({ id: id(), type: "callout", tone: "tip", title: "참고", body: inlineText(body.join("\n").trim()) });
      }
      continue;
    }

    const list = line.match(/^([-*]|\d+\.)\s+(.+)$/);
    if (list) {
      const style = /^\d/.test(list[1]) ? "ordered" as const : "unordered" as const;
      const items: string[] = [];
      const itemPattern = style === "ordered" ? /^\d+\.\s+(.+)$/ : /^[-*]\s+(.+)$/;
      while (cursor < lines.length) {
        const item = lines[cursor].match(itemPattern);
        if (!item) break;
        items.push(inlineText(item[1].replace(/^\[[ xX]\]\s*/, "")));
        cursor += 1;
      }
      blocks.push({ id: id(), type: "list", style, items });
      continue;
    }

    const paragraph: string[] = [line.trim()];
    cursor += 1;
    while (cursor < lines.length && lines[cursor].trim() && !startsMarkdownBlock(lines[cursor].trimEnd())) paragraph.push(lines[cursor++].trim());
    blocks.push({ id: id(), type: "paragraph", text: inlineText(paragraph.join("\n")) });
  }
  return blocks;
}

export function lessonBlocksToMarkdown(blocks: LessonContentBlock[]): string {
  return blocks.map((block) => {
    if ((block.type === "code" && block.presentation) || block.foldEnd || block.projectKey || block.speakerSide || block.align || ("tabTitle" in block && block.tabTitle !== undefined) || (block.type === "media" && block.crop) || block.type === "table" || block.type === "divider") return `:::block\n${JSON.stringify(block)}\n:::`;
    switch (block.type) {
        case "question": return `:::question\n${JSON.stringify(block)}\n:::`;
      case "media": return `![${block.alt.replace(/\]/g, "")}](attachment:${block.uploadId})${lessonImageWidthSuffix(block.widthPercent)}`;
      case "heading": return `${"#".repeat(block.level)} ${block.text}`;
      case "paragraph": return block.text;
      case "list": return block.items.map((item, index) => `${block.style === "ordered" ? `${index + 1}.` : "-"} ${item}`).join("\n");
      case "code": {
        const fence = "`".repeat((block.code.match(/`+/g) ?? []).reduce((length, run) => Math.max(length, run.length + 1), 3));
        return `${fence}${block.language} {#${block.id}}${block.purpose ? ` ${block.purpose}` : ""}\n${block.code}\n${fence}`;
      }
      case "output": return quoteMarkdown("[!OUTPUT]", block.text);
      case "practice": return quoteMarkdown(`[!PRACTICE] ${block.title}`, block.body);
      case "callout": return quoteMarkdown(`[!${block.tone === "warning" ? "WARNING" : block.tone === "tip" ? "TIP" : "NOTE"}] ${block.title}`, block.body);
    }
  }).join("\n\n");
}

const quoteMarkdown = (marker: string, body: string) => [marker, ...body.split("\n")].map((line) => `> ${line}`).join("\n");

export function getLessonUnits(lesson: Pick<Lesson, "blocks" | "id" | "kind" | "legacyContent" | "resources" | "sections" | "title" | "unitId" | "unitTitle" | "units">): LessonUnit[] {
  if (lesson.kind === "external") return [];
  if (lesson.units !== undefined) return lesson.units;
  return [{
    id: lesson.unitId,
    sequence: 1,
    title: lesson.unitTitle || lesson.title,
    legacyContent: lesson.legacyContent,
    contentSchemaVersion: 1,
    blocks: getLessonBlocks(lesson),
    resources: lesson.resources ?? [],
  }];
}

export function legacySectionsToBlocks(sections: LegacyLessonSection[]): LessonContentBlock[] {
  return sections.flatMap((section): LessonContentBlock[] => {
    const blocks: LessonContentBlock[] = [
      { id: `${section.id}-heading`, type: "heading", level: 2, text: section.title },
    ];
    if (section.body) blocks.push({ id: `${section.id}-body`, type: "paragraph", text: section.body });
    if (section.bullets?.length) blocks.push({ id: `${section.id}-list`, type: "list", style: "unordered", items: section.bullets });
    if (section.code) blocks.push({ id: `${section.id}-code`, type: "code", language: "python", code: section.code });
    if (section.output) blocks.push({ id: `${section.id}-output`, type: "output", text: section.output });
    if (section.practice) blocks.push({ id: `${section.id}-practice`, type: "practice", title: "실습", body: section.practice });
    return blocks;
  });
}

export function createLessonBlock(type: LessonContentBlock["type"], id: string): LessonContentBlock {
  switch (type) {
    case "divider": return { id, type };
    case "table": return { id, type, rows: [["", ""], ["", ""]], header: true };
    case "question": return { id, type, kind: "choice", prompt: "", choices: ["선택지 1", "선택지 2"], required: false };
    case "media": return { id, type, uploadId: "", alt: "" };
    case "heading": return { id, type, level: 2, text: "새 제목" };
    case "paragraph": return { id, type, text: "" };
    case "list": return { id, type, style: "unordered", items: [""] };
    case "code": return { id, type, language: "python", code: "" };
    case "output": return { id, type, text: "" };
    case "practice": return { id, type, title: "실습", body: "" };
    case "callout": return { id, type, tone: "info", title: "참고", body: "" };
  }
}
