import type { studentLearningAccess } from "./api/student-learning-repository";

export type StudentLearningAccess = ReturnType<typeof studentLearningAccess>;
export type StudentLearning = Awaited<ReturnType<StudentLearningAccess["summary"]>>;
export type LearningPage = StudentLearning["pages"][number];
export type LearningBlock = LearningPage["blocks"][number];
export type LearningAttempt = Awaited<ReturnType<StudentLearningAccess["attempts"]>>["items"][number];
export type Assessment = Awaited<ReturnType<StudentLearningAccess["assessment"]>>[number];
export { AssessmentConflict } from "./api/learning-assessment";
