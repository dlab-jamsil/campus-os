import type { JSONContent } from "@tiptap/core";
import type { LessonContentBlock } from "../models";
import { parseLessonInline, type LessonInline } from "./inline-format";

export const richTextColors = { red: "#b42318", orange: "#a54413", green: "#167047", blue: "#2459ad", purple: "#7646a8" } as const;
const textNodes = (text: string, marks: JSONContent["marks"] = []): JSONContent[] => text.split("\n").flatMap((line, index) => [
  ...(index ? [{ type: "hardBreak" }] : []), ...(line ? [{ type: "text", text: line, marks }] : []),
]);
function inlineNodes(nodes: LessonInline[], marks: NonNullable<JSONContent["marks"]> = []): JSONContent[] {
  return nodes.flatMap(node => {
    if (node.type === "text") return textNodes(node.text, marks);
    if (node.type === "code") return textNodes(node.text, [...marks, { type: "code" }]);
    if (!("children" in node)) return [];
    const mark = node.type === "decoration" ? { type: "classroom_" + node.tag, attrs: { value: node.value } } : node.type === "color" ? { type: "textStyle", attrs: { color: richTextColors[node.color!] } }
      : node.type === "size" ? { type: "textStyle", attrs: { fontSize: `${node.size}px` } } : { type: node.type };
    // ProseMirror allows one mark of each type, so combine font size and colour.
    const previous = marks.find(item => item.type === mark.type);
    return inlineNodes(node.children, [...marks.filter(item => item.type !== mark.type), { ...mark, attrs: { ...previous?.attrs, ...mark.attrs } }]);
  });
}
const paragraph = (text: string): JSONContent => ({ type: "paragraph", content: inlineNodes(parseLessonInline(text)) });
const literal = (node: JSONContent): string => node.type === "hardBreak" ? "\n" : node.text ?? (node.content ?? []).map(literal).join("");
const escapeText = (text: string) => text.replace(/[\\`*~\[\]]/g, "\\$&");
function inlineText(node: JSONContent): string {
  if (node.type === "hardBreak") return "\n";
  if (node.type !== "text") return (node.content ?? []).map(inlineText).join("");
  if (node.marks?.some(mark => mark.type === "code")) {
    const text = node.text ?? ""; const fence = "`".repeat(Math.max(1, ...(text.match(/`+/g) ?? []).map(run => run.length + 1)));
    return `${fence}${text.startsWith("`") || text.endsWith("`") ? " " : ""}${text}${text.startsWith("`") || text.endsWith("`") ? " " : ""}${fence}`;
  }
  let text = escapeText(node.text ?? "");
  for (const mark of node.marks ?? []) {
    if (mark.type.startsWith("classroom_")) {
      const tag = mark.type.slice("classroom_".length);
      const raw = mark.attrs?.value || "";
      const value = tag === "link" ? encodeURIComponent(raw) : raw;
      text = `[${tag}${value ? "=" + value : ""}]${text}[/${tag}]`;
      continue;
    }
    if (mark.type === "textStyle") {
      const color = Object.entries(richTextColors).find(([, value]) => value === mark.attrs?.color)?.[0];
      const size = Number.parseInt(mark.attrs?.fontSize ?? "", 10);
      if (color) text = `[color=${color}]${text}[/color]`;
      if (size >= 11 && size <= 72) text = `[size=${size}]${text}[/size]`;
    } else if (["bold", "italic", "strike"].includes(mark.type)) {
      const wrapper = mark.type === "bold" ? "**" : mark.type === "italic" ? "*" : "~~";
      text = wrapper + text + wrapper;
    }
  }
  return text;
}
export function blocksToRichDocument(blocks: LessonContentBlock[]): JSONContent {
  return { type: "doc", content: blocks.map((block): JSONContent => {
    const attrs = { foldEnd:block.foldEnd, speakerSide:block.speakerSide, projectKey:block.projectKey, id: block.id, textAlign: block.align ?? "left" };
    switch (block.type) {
      case "heading": return { type: "heading", attrs: { ...attrs, level: block.level }, content: inlineNodes(parseLessonInline(block.text)) };
      case "paragraph": return { ...paragraph(block.text), attrs };
      case "list": return { type: block.style === "ordered" ? "orderedList" : "bulletList", attrs, content: block.items.map(item => ({ type: "listItem", content: [paragraph(item)] })) };
      case "code": return { type: "codeBlock", attrs: { ...attrs, language: block.language, presentation: block.presentation, purpose: block.purpose, tabTitle: block.tabTitle }, content: block.code ? [{ type: "text", text: block.code }] : [] };
      case "media": return { type: "lessonMedia", attrs: { ...attrs, ...block } };
      case "divider": return { type: "horizontalRule", attrs };
      case "table": return { type: "table", attrs, content: block.rows.map((row, index) => ({ type: "tableRow", content: row.map(cell => ({ type: block.header && index === 0 ? "tableHeader" : "tableCell", content: [paragraph(cell)] })) })) };
      case "callout": case "practice": return { type: "lessonCallout", attrs: { ...attrs, kind: block.type, title: block.title, tone: block.type === "callout" ? block.tone : "tip", tabTitle: block.type === "practice" ? block.tabTitle : undefined }, content: [paragraph(block.body)] };
      case "output": return { type: "lessonOutput", attrs, content: block.text ? [{ type: "text", text: block.text }] : [] };
      case "question": throw new Error("문제는 문제 편집기에서 작성합니다.");
    }
  }) };
}
export function richDocumentToBlocks(document: JSONContent): LessonContentBlock[] {
  return (document.content ?? []).map((node): LessonContentBlock => {
    const id = node.attrs?.id || `body-${crypto.randomUUID()}`;
    const align = node.attrs?.textAlign && node.attrs.textAlign !== "left" ? { align: node.attrs.textAlign as "center" | "right" } : {};
    const common = { id, ...align, ...(node.attrs?.foldEnd && { foldEnd:node.attrs.foldEnd }), ...(node.attrs?.speakerSide && { speakerSide:node.attrs.speakerSide }), ...(node.attrs?.projectKey && { projectKey:node.attrs.projectKey }) };
    switch (node.type) {
      case "heading": return { ...common, type: "heading", level: node.attrs?.level === 3 ? 3 : 2, text: inlineText(node) };
      case "bulletList": case "orderedList": return { ...common, type: "list", style: node.type === "orderedList" ? "ordered" : "unordered", items: (node.content ?? []).map(inlineText) };
      case "codeBlock": return { ...common, type: "code", ...(node.attrs?.presentation === "idle" && {presentation: "idle" as const}), code: literal(node), language: node.attrs?.language ?? "text", purpose: node.attrs?.purpose ?? "example", ...(node.attrs?.tabTitle === undefined ? {} : { tabTitle: node.attrs.tabTitle }) };
      case "lessonMedia": return { ...common, type: "media", uploadId: node.attrs!.uploadId, alt: node.attrs?.alt ?? "", ...(node.attrs?.widthPercent ? { widthPercent: node.attrs.widthPercent } : {}), ...(node.attrs?.crop ? { crop: node.attrs.crop } : {}) };
      case "horizontalRule": return { ...common, type: "divider" };
      case "table": return { ...common, type: "table", header: node.content?.[0]?.content?.[0]?.type === "tableHeader", rows: (node.content ?? []).map(row => (row.content ?? []).map(cell => (cell.content ?? []).map(inlineText).join("\n"))) };
      case "lessonCallout": {
        const body = (node.content ?? []).map(inlineText).join("\n");
        return node.attrs?.kind === "practice" ? { ...common, type: "practice", title: node.attrs.title ?? "", body, ...(node.attrs.tabTitle == null ? {} : { tabTitle: node.attrs.tabTitle }) }
          : { ...common, type: "callout", title: node.attrs?.title ?? "", tone: node.attrs?.tone ?? "info", body };
      }
      case "lessonOutput": return { ...common, type: "output", text: literal(node) };
      default: return { ...common, type: "paragraph", text: inlineText(node) };
    }
  });
}
