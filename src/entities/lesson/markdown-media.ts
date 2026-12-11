import { closesMarkdownFence, markdownFence, type MarkdownFence } from "./markdown-fence";

// Keep media outside code fences and question envelopes, even when the cursor is inside one.
export function markdownMediaPosition(markdown: string, cursor: number): number {
  const offset = Math.max(0, Math.min(cursor, markdown.length));
  let fence: MarkdownFence | null = null;
  let question = false;
  let start = 0;
  for (const line of markdown.split("\n")) {
    const end = start + line.length;
    const content = line.replace(/\r$/, "");
    if (!fence && !question && offset === start) return start;
    if (fence) {
      if (closesMarkdownFence(content, fence)) fence = null;
    } else if (question) {
      if (line.trim() === ":::") question = false;
    } else {
      fence = markdownFence(content);
      question = line.trim() === ":::question";
    }
    if (end >= offset && !fence && !question) return end;
    start = end + 1;
  }
  throw new Error("코드 또는 문제 블록을 닫은 뒤 이미지·영상을 추가해 주세요.");
}

export function insertMarkdownMedia(markdown: string, position: number, uploadId: string, title: string) {
  const before = markdown.slice(0, position);
  const after = markdown.slice(position);
  const block = `![${title.replace(/[\]\r\n]/g, "")}](attachment:${uploadId})`;
  const prefix = before + (before ? "\n".repeat(Math.max(0, 2 - (before.match(/\n*$/)?.[0].length ?? 0))) : "");
  const suffix = "\n".repeat(Math.max(0, 2 - (after.match(/^\n*/)?.[0].length ?? 0))) + after;
  return { markdown: prefix + block + suffix, cursor: prefix.length + block.length + 2 };
}
