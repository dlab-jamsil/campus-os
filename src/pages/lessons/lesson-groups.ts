import type { Lesson, LessonCollection } from "../../entities/models";

export const lessonsInCollection = (collection: LessonCollection, rows: Lesson[]) => collection.lessonIds
  .map((id) => rows.find((lesson) => lesson.id === id))
  .filter((lesson): lesson is Lesson => Boolean(lesson));

export function standaloneSites(collections: LessonCollection[], lessons: Lesson[]) {
  const inCollections = new Set(collections.flatMap(collection => collection.lessonIds));
  return lessons.filter(lesson => lesson.kind === "external" && !inCollections.has(lesson.id));
}
