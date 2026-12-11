import type { Lesson } from "../models";

export function lessonPageNeighbors(chapters: Lesson[], chapterId?: string, pageId?: string | null) {
  const pages = chapters.flatMap(chapter => (chapter.units ?? []).flatMap(unit =>
    unit.id ? [{ chapter, pageId: unit.id }] : [],
  ));
  const current = pages.findIndex(page => page.chapter.id === chapterId && page.pageId === pageId);
  const chapterIndex = chapters.findIndex(chapter => chapter.id === chapterId);
  const before = chapters.slice(0, chapterIndex).reverse().find(chapter => chapter.units?.length);
  const after = chapters.slice(chapterIndex + 1).find(chapter => chapter.units?.length);
  return {
    previous: current > 0 ? pages[current - 1] : undefined,
    next: current >= 0 ? pages[current + 1] : undefined,
    before,
    after,
  };
}
