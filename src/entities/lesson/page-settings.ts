import type { LessonUnit } from "../models";

export const defaultStudyOptions = {
  showExercisesImmediately: false,
  allowExampleRun: true,
  allowExampleEdit: true,
  openOnReview: true,
};
export type LessonStudyOptions = typeof defaultStudyOptions;

export const lessonTypes = [
  "book",
  "practice",
  "video",
  "code",
  "note",
  "quiz",
] as const;
export type LessonPageSettings = {
  subtitle: string;
  lessonType: (typeof lessonTypes)[number];
  graded: boolean;
};
export const lessonTypeLabels = {
  book: "교재",
  practice: "실습",
  video: "영상",
  code: "코드 실습",
  note: "정리",
  quiz: "퀴즈",
};

export function pageSettings(unit: LessonUnit): LessonPageSettings {
  if (unit.settings) return unit.settings;
  const code = unit.blocks.some(
    (block) => block.type === "code" && block.purpose !== "example",
  );
  const quiz = unit.blocks.some(
    (block) => block.type === "question" && block.kind !== "essay",
  );
  return {
    subtitle: "",
    lessonType: code ? "code" : quiz ? "quiz" : "book",
    graded: true,
  };
}
export function countsTowardsGrade(unit: LessonUnit) {
  return (
    !unit.settings ||
    (unit.settings.graded &&
      ["code", "quiz"].includes(unit.settings.lessonType))
  );
}
export function visibleLessonBlocks(unit: LessonUnit) {
  if (!unit.settings) return unit.blocks;
  const kind = unit.settings.lessonType;
  return unit.blocks.filter((block) => {
    if (block.type === "question")
      return !["video", "note", "code"].includes(kind);
    if (block.type === "code" && block.purpose !== "example")
      return !["video", "note", "quiz"].includes(kind);
    return true;
  });
}

export const chapterKinds: string[] = ["개념", "문법", "기능", "프로젝트"];

/** 편집 목차에서 비슷한 제목의 페이지를 구분하는 표시: 유형, 첨부, 채점. */
export function pageMarks(unit: LessonUnit) {
  const settings = pageSettings(unit);
  return {
    type: lessonTypeLabels[settings.lessonType],
    attachment: unit.resources.length > 0,
    graded: ["code", "quiz"].includes(settings.lessonType) && settings.graded,
  };
}
