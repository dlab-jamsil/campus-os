export type InlineSourceRange = { start: number; end: number; open: string; close: string; size?: number; atomic?: boolean };

/** Distribute an enclosing size to the unselected text, keeping other marks balanced. */
export function resetLessonSize(source: string, start: number, end: number, ranges: InlineSourceRange[]) {
  const sizes = ranges.filter(range => range.size !== undefined && range.start + range.open.length < end && range.end - range.close.length > start);
  const roots = sizes.filter(range => !sizes.some(parent => parent !== range && parent.start <= range.start && parent.end >= range.end)).sort((a, b) => a.start - b.start);
  if (!roots.length || start === end) return { value: source, start, end };
  let value = "", selectionStart: number | undefined, selectionEnd: number | undefined;
  const text = (from: number, to: number, size?: number, code?: string) => {
    const cuts = [...new Set([from, to, Math.max(from, Math.min(to, start)), Math.max(from, Math.min(to, end))])].sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i += 1) {
      const left = cuts[i - 1], right = cuts[i];
      if (left === right) continue;
      const selected = left >= start && right <= end;
      const raw = source.slice(left, right);
      const sizeOpen = size !== undefined && !selected ? `[size=${size}]` : "";
      // Spaces separate a split code fragment from literal backticks at its edges.
      const padding = code && (raw.startsWith("`") || raw.endsWith("`")) ? " " : "";
      value += sizeOpen + (code ?? "") + padding;
      if (selected) selectionStart ??= value.length;
      value += raw;
      if (selected) selectionEnd = value.length;
      value += padding + (code ?? "") + (sizeOpen ? "[/size]" : "");
    }
  };
  const contents = (from: number, to: number, size?: number) => {
    const nested = ranges.filter(range => range.start >= from && range.end <= to).sort((a, b) => a.start - b.start || b.end - a.end);
    let cursor = from;
    for (const range of nested) {
      if (range.start < cursor) continue;
      text(cursor, range.start, size);
      const innerStart = range.start + range.open.length, innerEnd = range.end - range.close.length;
      if (range.atomic) text(innerStart, innerEnd, size, range.open);
      else if (range.size !== undefined) contents(innerStart, innerEnd, range.size);
      else { value += range.open; contents(innerStart, innerEnd, size); value += range.close; }
      cursor = range.end;
    }
    text(cursor, to, size);
  };
  let cursor = 0;
  for (const root of roots) {
    text(cursor, root.start);
    contents(root.start + root.open.length, root.end - root.close.length, root.size);
    cursor = root.end;
  }
  text(cursor, source.length);
  return { value, start: selectionStart ?? Math.min(start, value.length), end: selectionEnd ?? Math.min(start, value.length) };
}
