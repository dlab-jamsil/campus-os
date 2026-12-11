import type { Lesson, LessonUnitProgress } from "../models";
import type { LessonAnswer } from "./learning";

export type PageProgressSummary = Pick<LessonUnitProgress, "unitId" | "visitedAt" | "completedAt" | "finalResult" | "completionType" | "graded" | "score"> & {
  answers?: Pick<LessonAnswer, "status">[];
};
export type ChapterProgressSummary = { lessonId: string; units: PageProgressSummary[] };
export type ProgressSummary = Record<string, ChapterProgressSummary>;
export type LoadProgressSummary = (signal: AbortSignal) => Promise<ProgressSummary>;

export function publicChapterIds(lessons: Lesson[]) {
  return lessons.filter(lesson => lesson.kind !== "external" && lesson.visibility === "학생 공개").map(lesson => lesson.id);
}
