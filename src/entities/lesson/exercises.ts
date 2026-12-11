import type { LessonContentBlock, LessonUnit } from "../models";
import type { LessonQuestionBlock } from "./learning";
import { isLessonPracticeCode } from "./code-purpose";
import { legacyMarkdownToBlocks, lessonBlocksToMarkdown, lessonContentSchemaVersion } from "./lesson-content";
import { retainQuestionResources } from "./question-images";

export type LessonExercise = LessonQuestionBlock | Extract<LessonContentBlock, { type: "code" }>;
export const isLessonExercise = (block: LessonContentBlock): block is LessonExercise => block.type === "question" || isLessonPracticeCode(block);
export const lessonBodyMarkdown = (unit: LessonUnit) => lessonBlocksToMarkdown(unit.blocks.filter(block => !isLessonExercise(block)));

/** A body replacement cannot delete exercises absent from the body editor. */
export function replaceLessonBody(unit: LessonUnit, incoming: LessonContentBlock[]): LessonUnit {
  const previous = unit.blocks.filter(isLessonExercise);
  const exercises = previous.flatMap(block => {
    const replacement = incoming.find(item => item.id === block.id);
    return replacement ? isLessonExercise(replacement) ? [replacement] : [] : [block];
  });
  const blocks = [...incoming.filter(block => !isLessonExercise(block)), ...exercises, ...incoming.filter(block => isLessonExercise(block) && !previous.some(item => item.id === block.id))];
  return { ...unit, blocks, contentSchemaVersion: lessonContentSchemaVersion,
    resources: retainQuestionResources(unit.blocks, blocks, unit.resources),
    answerRules: unit.answerRules?.filter(rule => blocks.some(block => block.id === rule.blockId && block.type === "question" && block.kind !== "essay")),
    gradingRules: unit.gradingRules?.filter(rule => blocks.some(block => block.id === rule.blockId && isLessonPracticeCode(block) && block.language === "python")),
  };
}

export function parseLessonBodyMarkdown(markdown: string, prefix: string, unit: LessonUnit) {
  return legacyMarkdownToBlocks(markdown, prefix, unit.blocks.filter(isLessonExercise).map(block => block.id)).map(block => {
    if (block.type !== "code") return block;
    const previous = unit.blocks.find(item => item.id === block.id && isLessonPracticeCode(item));
    return { ...block, purpose: block.purpose ?? (previous ? "practice" : "example"),
      ...(block.tabTitle === undefined && previous?.type === "code" && previous.tabTitle !== undefined ? { tabTitle: previous.tabTitle } : {}),
    };
  });
}
