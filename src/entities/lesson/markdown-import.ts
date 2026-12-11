import { MARKDOWN_PAGE_MARKERS } from "./markdown-format";
import type { Lesson, LessonUnit } from "../models";
import { legacyMarkdownToBlocks } from "./lesson-content";
import { closesMarkdownFence, markdownFence, type MarkdownFence } from "./markdown-fence";
export type MarkdownChapter = { id: string; fileName: string; title: string; source: string; split: boolean; warnings: string[] };
export function markdownChapter(fileName: string, source: string): MarkdownChapter {
  const clean = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  let fence: MarkdownFence | null = null;
  let title = fileName.replace(/\.(md|markdown)$/i, "");
  for (const line of clean.split("\n")) {
    if (fence) { if (closesMarkdownFence(line, fence)) fence = null; continue; }
    fence = markdownFence(line);
    if (fence) continue;
    const heading = line.match(/^#\s+(.+)$/);
    if (heading) { title = heading[1].trim(); break; }
  }
  return { id: crypto.randomUUID(), fileName, title, source: clean, split: true, warnings: markdownWarnings(clean) };
}
function markdownWarnings(source: string) {
  const result: string[] = [];
  if (/"(?:promptImage|choiceImages)"\s*:/.test(source)) result.push("문제 이미지는 자동 업로드되지 않습니다. 가져온 뒤 문제와 보기에서 원본 이미지를 다시 선택해 주세요.");
  if (/!\[[^\]]*\]\((?!attachment:)[^)]+\)/.test(source)) result.push("이미지 경로는 자동 업로드되지 않습니다. 가져온 뒤 본문에서 파일을 삽입해 주세요.");
  if (/<(?:img|video|iframe|table)\b/i.test(source) || /^\s*\|.+\|\s*$/m.test(source)) result.push("HTML·표는 원문 텍스트로 가져옵니다. 미리보기에서 확인해 주세요.");
  if (/^---\n[\s\S]*?\n---/.test(source)) result.push("문서 앞의 메타데이터는 본문으로 가져옵니다.");
  return result;
}
export function markdownUnits(chapter: MarkdownChapter): LessonUnit[] {
  const lines = chapter.source.split("\n");
  const pages: { title: string; lines: string[] }[] = [];
  let current = { title: chapter.title, lines: [] as string[] }; let fence: MarkdownFence | null = null; let hasPageHeading = false; let firstHeading = true;
  // Only markers outside fences and immediately before H2 opt in to explicit pages.
  let scanFence: MarkdownFence | null = null;
  const markedPages = new Set<number>();
  lines.forEach((line, index) => {
    if (scanFence) { if (closesMarkdownFence(line, scanFence)) scanFence = null; return; }
    scanFence = markdownFence(line);
    if (!scanFence && MARKDOWN_PAGE_MARKERS.includes(line) && /^##\s+.+$/.test(lines[index + 1] ?? "")) markedPages.add(index + 1);
  });
  for (const [index, line] of lines.entries()) {
    if (fence) { current.lines.push(line); if (closesMarkdownFence(line, fence)) fence = null; continue; }
    fence = markdownFence(line);
    if (fence) { current.lines.push(line); continue; }
    if (markedPages.has(index + 1)) continue;
    if (!fence && firstHeading && /^#\s+/.test(line)) { firstHeading = false; continue; }
    const heading = !fence && chapter.split && (!markedPages.size || markedPages.has(index)) ? line.match(/^##\s+(.+)$/) : null;
    if (heading) { if (hasPageHeading || current.lines.some(s => s.trim())) pages.push(current); hasPageHeading = true; current = { title: heading[1].trim(), lines: [] }; }
    else current.lines.push(line);
  }
  if (hasPageHeading || current.lines.some(s => s.trim()) || !pages.length) pages.push(current);
  return pages.map((p,index) => ({ sequence: index + 1, title: p.title, contentSchemaVersion: 1, blocks: legacyMarkdownToBlocks(p.lines.join("\n"), `import-${chapter.id}-${index}`), resources: [] }));
}
export function importedLesson(chapter: MarkdownChapter, collectionId: string): Lesson {
  return { id: `import-${chapter.id}`, importId: chapter.id, collectionId, title: chapter.title.trim(), course: "", level: "전체", visibility: "강사 전용", summary: "", tags: [], kind: "document", units: markdownUnits(chapter), sections: [] };
}
