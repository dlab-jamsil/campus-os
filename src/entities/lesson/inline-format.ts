import { safeLessonLink, type StyleTag } from "./classroom-text-style";
import { formatLessonSize, inlineTagEnd } from "./inline-size";
import { resetLessonSize, type InlineSourceRange } from "./inline-size-reset";
export const lessonTextColors = [
  { value: "red", label: "빨강" },
  { value: "orange", label: "주황" },
  { value: "green", label: "초록" },
  { value: "blue", label: "파랑" },
  { value: "purple", label: "보라" },
] as const;
export type LessonTextColor = typeof lessonTextColors[number]["value"];
export type InlineFormat = "bold" | "italic" | "strike" | "code" | "clear" | LessonTextColor | "default" | { size: number | null };
export type LessonInline = { type: "text" | "code"; text: string }
  | { type: "decoration"; tag: StyleTag; value: string; children: LessonInline[] }
  | { type: "bold" | "italic" | "strike" | "color" | "size"; children: LessonInline[]; color?: LessonTextColor; size?: number };

/** A deliberately small text grammar: never interpret HTML, URLs, or arbitrary CSS. */
export function parseLessonInline(source: string, depth = 0, ranges?: InlineSourceRange[], offset = 0): LessonInline[] {
  if (depth >= 16) return [{ type: "text", text: source }];
  const pattern = /\\([\\`*~\[\]])|(?<!`)(`+)(?!`)([^\n]*?)(?<!`)\2(?!`)|\[color=(red|orange|green|blue|purple)\]|\*\*\*([^\n]+?)\*\*\*|\*\*([^\n]+?)\*\*|\*([^*\n]+?)\*|~~([^\n]+?)~~|\[size=(1[1-9]|[2-6]\d|7[0-2])\]|\[(u|sup|sub|key|badge|highlight|ink|font|link)(?:=([^\]\n]{1,2048}))?\]/g;
  const nodes: LessonInline[] = [];
  let cursor = 0;
  for (const match of source.matchAll(pattern)) {
    if (match.index < cursor) continue;
    if (match.index > cursor) nodes.push({ type: "text", text: source.slice(cursor, match.index) });
    const children = (content: string, open: string, close: string, size?: number) => {
      ranges?.push({ start: offset + match.index, end: offset + match.index + open.length + content.length + close.length, open, close, size });
      return parseLessonInline(content, depth + 1, ranges, offset + match.index + open.length);
    };
    if (match[1]) nodes.push({ type: "text", text: match[1] });
    else if (match[2]) {
      ranges?.push({ start: offset + match.index, end: offset + match.index + match[0].length, open: match[2], close: match[2], atomic: true });
      nodes.push({ type: "code", text: /^ .+ $/.test(match[3]) && match[3].trim() ? match[3].slice(1, -1) : match[3] });
    }
    else if (match[4]) {
      const end = inlineTagEnd(source, match.index + match[0].length, "color");
      if (end) {
        nodes.push({ type: "color", color: match[4] as LessonTextColor, children: children(source.slice(match.index + match[0].length, end.start), match[0], "[/color]") });
        cursor = end.end; continue;
      }
      nodes.push({ type: "text", text: match[0] });
    }
    else if (match[5]) nodes.push({ type: "bold", children: [{ type: "italic", children: children(match[5], "***", "***") }] });
    else if (match[6]) nodes.push({ type: "bold", children: children(match[6], "**", "**") });
    else if (match[7]) nodes.push({ type: "italic", children: children(match[7], "*", "*") });
    else if (match[8]) nodes.push({ type: "strike", children: children(match[8], "~~", "~~") });
    else if (match[10]) {
      const tag = match[10] as StyleTag;
      const close = `[/${tag}]`;
      const start = match.index + match[0].length;
      const end = source.indexOf(close, start);
      let value = match[11] ?? "";
      if (tag === "link") { try { value = safeLessonLink(decodeURIComponent(value)); } catch { value = ""; } }
      const valid = tag === "link" ? Boolean(value) : tag === "font" ? ["sans","serif","mono"].includes(value)
        : ["ink","highlight"].includes(tag) ? /^#[a-f0-9]{6}$/i.test(value) : !value;
      if (valid && end >= start && !source.slice(start,end).includes("\n")) {
        nodes.push({ type: "decoration", tag, value, children: children(source.slice(start,end), match[0], close) });
        cursor = end + close.length; continue;
      }
      nodes.push({ type: "text", text: match[0] });
    }
    else {
      const end = inlineTagEnd(source, match.index + match[0].length, "size");
      if (end) {
        nodes.push({ type: "size", size: Number(match[9]), children: children(source.slice(match.index + match[0].length, end.start), match[0], "[/size]", Number(match[9])) });
        cursor = end.end; continue;
      }
      nodes.push({ type: "text", text: match[0] });
    }
    cursor = match.index + match[0].length;
  }
  if (cursor < source.length) nodes.push({ type: "text", text: source.slice(cursor) });
  return nodes;
}

export function lessonInlinePlainText(source: string): string {
  const flatten = (nodes: LessonInline[]): string => nodes.map(node => "text" in node ? node.text : flatten(node.children)).join("");
  return flatten(parseLessonInline(source));
}

const marks = { bold: "**", italic: "*", strike: "~~", code: "`" } as const;
const removeColors = (source: string): string => {
  const next = source.replace(/\[color=(?:red|orange|green|blue|purple)\]([^\n]*?)\[\/color\]/g, "$1");
  return next === source ? source : removeColors(next);
};

/** Return a replacement and selection together so toolbar clicks keep the authored range. */
export function formatLessonSelection(value: string, start: number, end: number, format: InlineFormat) {
  start = Math.max(0, Math.min(start, value.length));
  end = Math.max(start, Math.min(end, value.length));
  if (typeof format === "object") {
    if (format.size !== null) return formatLessonSize(value, start, end, format.size);
    const ranges: InlineSourceRange[] = []; parseLessonInline(value, 0, ranges);
    return resetLessonSize(value, start, end, ranges);
  }
  let selected = value.slice(start, end);
  let replacement = selected;
  let inset = 0;
  let selectionLength = selected.length;
  const marker = format === "code" ? "`".repeat(Math.max(1, ...(selected.match(/`+/g) ?? []).map(run => run.length + 1))) : format in marks ? marks[format as keyof typeof marks] : undefined;
  const color = lessonTextColors.some(item => item.value === format);
  const colorBefore = value.slice(0, start).match(/\[color=(red|orange|green|blue|purple)\]$/)?.[0];
  if ((color || format === "default" || format === "clear") && colorBefore && value.slice(end).startsWith("[/color]")) {
    start -= colorBefore.length; end += "[/color]".length;
  }
  if (format === "clear") {
    // Expand whole surrounding marks too when the toolbar has kept only their text selected.
    let expanded = true;
    while (expanded) {
      expanded = false;
      const colorMark = value.slice(0, start).match(/\[color=(red|orange|green|blue|purple)\]$/)?.[0];
      const sizeMark = value.slice(0, start).match(/\[size=(?:1[1-9]|[2-6]\d|7[0-2])\]$/)?.[0];
      const codeMark = value.slice(0, start).match(/`+ ?$/)?.[0];
      for (const mark of [colorMark, sizeMark, codeMark, "**", "~~", "*"]) {
        const close = mark === colorMark ? "[/color]" : mark === sizeMark ? "[/size]" : mark === codeMark && mark?.endsWith(" ") ? " " + mark.trim() : mark;
        if (mark && close && value.slice(0, start).endsWith(mark) && value.slice(end).startsWith(close)) {
          start -= mark.length; end += close.length; expanded = true; break;
        }
      }
    }
    replacement = lessonInlinePlainText(value.slice(start, end));
    selectionLength = replacement.length;
  } else if (format === "default") {
    replacement = removeColors(selected); selectionLength = replacement.length;
  } else if (marker && value.slice(0, start).endsWith(marker) && value.slice(end).startsWith(marker)
    && (format !== "italic" || ((value.slice(0, start).match(/\*+$/)?.[0].length ?? 0) % 2 === 1 && (value.slice(end).match(/^\*+/)?.[0].length ?? 0) % 2 === 1))) {
    start -= marker.length; end += marker.length;
  } else {
    selected ||= "텍스트";
    // Format lines separately to preserve list items and Markdown block boundaries.
    const padCode = format === "code" && (selected.startsWith("`") || selected.endsWith("`"));
    const prefix = color ? `[color=${format}]` : marker! + (padCode ? " " : "");
    const suffix = color ? "[/color]" : (padCode ? " " : "") + marker!;
    const lines = selected.split("\n");
    replacement = lines.map(line => {
      if (!line.trim()) return line;
      const trimmed = line.trim();
      const content = color ? removeColors(trimmed) : trimmed;
      const wrapped = content.startsWith(prefix) && content.endsWith(suffix) && content.length >= prefix.length + suffix.length;
      return line.slice(0, line.indexOf(trimmed)) + (wrapped ? content.slice(prefix.length, -suffix.length) : prefix + content + suffix) + line.slice(line.indexOf(trimmed) + trimmed.length);
    }).join("\n");
    if (lines.length === 1 && replacement.startsWith(prefix) && replacement.endsWith(suffix)) {
      inset = prefix.length; selectionLength = replacement.length - prefix.length - suffix.length;
    } else selectionLength = replacement.length;
  }
  return { value: value.slice(0, start) + replacement + value.slice(end), start: start + inset, end: start + inset + selectionLength };
}
