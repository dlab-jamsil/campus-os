import type { MyLearningState } from "./my-learning";
import type { ProgressSummary } from "./progress-summary";
import type { Lesson, LessonCollection } from "../models";

type PageTarget = { id: string; title: string; chapterTitle: string; pageTitle: string; search: string };
export type LessonContinuation = PageTarget & { state: MyLearningState };

export function findLessonContinuation(collection: LessonCollection, lessons: Lesson[], summary: ProgressSummary): LessonContinuation | null {
  const chapters = collection.lessonIds.map((id) => lessons.find((lesson) => lesson.id === id && lesson.visibility === "학생 공개")).filter((lesson): lesson is Lesson => Boolean(lesson));
  let started = false;
  let lastPage: PageTarget | null = null;
  let firstIncomplete: PageTarget | null = null;
  let recent: { date: string; page: PageTarget } | null = null;
  for (const chapter of chapters) {
    if (chapter.kind === "external") continue;
    const units = [...(chapter.units ?? [])].sort((a, b) => a.sequence - b.sequence);
    if (units.length === 0) continue;
    const progress = summary[chapter.id];
    if (progress?.lessonId !== chapter.id) throw new Error("학습 진도가 선택한 챕터와 일치하지 않습니다.");
    for (const unit of units) {
      if (!unit.id) throw new Error("학습 페이지 정보가 올바르지 않습니다.");
      const saved = progress.units.find((item) => item.unitId === unit.id);
      if (!saved) throw new Error("학습 페이지가 변경되었습니다. 자료를 다시 불러와 주세요.");
      if (saved.visitedAt || saved.completedAt || saved.finalResult || saved.answers?.length) started = true;
      const search = new URLSearchParams({ collection: collection.id, chapter: chapter.id, page: unit.id });
      lastPage = { id: collection.id, title: collection.title, chapterTitle: chapter.title, pageTitle: unit.title, search: `?${search}` };
      if (!saved.completedAt && !firstIncomplete) firstIncomplete = lastPage;
      if (saved.visitedAt && (!recent || saved.visitedAt > recent.date)) recent = { date: saved.visitedAt, page: lastPage };
    }
  }
  const target = recent?.page ?? firstIncomplete ?? lastPage;
  if (!target) return null;
  return { ...target, state: !firstIncomplete ? "DONE" : started ? "IN_PROGRESS" : "NOT_STARTED" };
}
