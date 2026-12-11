export type MarkdownFence = { delimiter: string; info: string };

export function markdownFence(line: string): MarkdownFence | null {
  const match = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  if (!match || (match[1][0] === "`" && match[2].includes("`"))) return null;
  return { delimiter: match[1], info: match[2].trim() };
}

export function closesMarkdownFence(line: string, fence: MarkdownFence): boolean {
  const match = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
  return Boolean(match && match[1][0] === fence.delimiter[0] && match[1].length >= fence.delimiter.length);
}
