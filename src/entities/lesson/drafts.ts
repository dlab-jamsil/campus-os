import type { Lesson, LessonUnit } from "../models";

export type LessonDraft = {
  base: Lesson;
  units: LessonUnit[];
  markdownDrafts: string[];
  lessonDraft: { title: string; summary: string; tags?: string[] };
};
export type LessonDraftStore = {
  read: (lessonId: string) => LessonDraft | null;
  write: (lessonId: string, draft: LessonDraft | null) => void;
};
