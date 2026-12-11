export const LESSON_FONT_MIN = 11;
export const LESSON_FONT_MAX = 72;
export const isLessonFontSize = (size: number) => Number.isInteger(size) && size >= LESSON_FONT_MIN && size <= LESSON_FONT_MAX;

export function inlineTagEnd(source: string, start: number, tag: "color" | "size") {
  const tokens = /\\.|(?<!`)(`+)(?!`)([^\n]*?)(?<!`)\1(?!`)|\[(?:color=(?:red|orange|green|blue|purple)|size=(?:1[1-9]|[2-6]\d|7[0-2]))\]|\[\/(?:color|size)\]|\n/g;
  tokens.lastIndex = start;
  let nesting = 1;
  for (let match = tokens.exec(source); match; match = tokens.exec(source)) {
    if (match[0] === "\n") return null;
    if (match[0].startsWith(`[${tag}=`)) nesting += 1;
    if (match[0] === `[/${tag}]` && --nesting === 0) return { start: match.index, end: tokens.lastIndex };
  }
  return null;
}

function removeSizes(source: string, depth = 0): string {
  if (depth >= 16) return source;
  const pattern = /\\.|(?<!`)(`+)(?!`)([^\n]*?)(?<!`)\1(?!`)|\[size=(?:1[1-9]|[2-6]\d|7[0-2])\]/g;
  let result = "", cursor = 0;
  for (const match of source.matchAll(pattern)) {
    if (match.index < cursor || !match[0].startsWith("[size=")) continue;
    const end = inlineTagEnd(source, match.index + match[0].length, "size");
    if (!end) continue;
    result += source.slice(cursor, match.index) + removeSizes(source.slice(match.index + match[0].length, end.start), depth + 1);
    cursor = end.end;
  }
  return result + source.slice(cursor);
}

export function formatLessonSize(value: string, start: number, end: number, size: number | null) {
  if (size !== null && !isLessonFontSize(size)) return { value, start, end };
  const selected = removeSizes(value.slice(start, end));
  const before = value.slice(0, start).match(/\[size=(?:1[1-9]|[2-6]\d|7[0-2])\]$/)?.[0];
  if (before && value.slice(end).startsWith("[/size]")) { start -= before.length; end += "[/size]".length; }
  const prefix = size === null ? "" : `[size=${size}]`, suffix = size === null ? "" : "[/size]";
  const lines = (selected || (size === null ? "" : "텍스트")).split("\n");
  const replacement = lines.map(line => {
    const text = line.trim();
    if (!text) return line;
    return line.slice(0, line.indexOf(text)) + prefix + text + suffix + line.slice(line.indexOf(text) + text.length);
  }).join("\n");
  const inset = lines.length === 1 ? (replacement.match(/^\s*/)?.[0].length ?? 0) + prefix.length : 0;
  const length = lines.length === 1 ? (selected || (size === null ? "" : "텍스트")).trim().length : replacement.length;
  return { value: value.slice(0, start) + replacement + value.slice(end), start: start + inset, end: start + inset + length };
}
