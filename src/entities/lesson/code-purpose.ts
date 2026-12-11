import type { LessonContentBlock } from "../models";
export type LessonCodeBlock = Extract<LessonContentBlock, { type: "code" }>;
/** Older lessons omit purpose and retain their runnable code and stable workspace IDs. */
export const isLessonPracticeCode = (block: LessonContentBlock): block is LessonCodeBlock => block.type === "code" && block.purpose !== "example";
