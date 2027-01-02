import type { LearningSummaryQuery, LessonLearningSummary, LessonListPage, LessonReviewQueueItem, LessonReviewQueueQuery } from "./learning-summary";
export type LessonQuestionImage = { uploadId: string; alt: string; widthPercent?: number; crop?: import("./media-size").LessonImageCrop };
export type LessonQuestionBlock = { id: string; type: "question"; kind: "choice" | "short" | "essay"; prompt: string; choices: string[]; required: boolean; padStarter?: string; tabTitle?: string; promptImage?: LessonQuestionImage; choiceImages?: (LessonQuestionImage | null)[] };
export type LessonAnswerRule = { blockId: string; acceptedAnswers: string[]; compactText?: boolean; caseSensitive: boolean };
export type LessonAnswer = { id: string; lessonId: string; unitId: string; studentId: string; blockId: string; kind: "choice" | "short" | "essay"; answer: string; status: "CORRECT" | "INCORRECT" | "PENDING" | "APPROVED" | "REVISION"; feedback: string; version: number; submittedAt: string; reviewedAt: string | null };
export type LessonAnswerInput = { lessonId: string; unitId: string; submissionId: string; blockId: string; answer: string };
export type LessonLearningPage = { progress: { studentId: string; studentName: string; classNames: string; lessonId: string; chapterTitle: string; unitId: string; pageTitle: string; visitedAt: string | null; completedAt: string | null; attemptCount: number; finalResult: string | null }; answers: LessonAnswer[] };
export type LessonLearningOverview = { collectionId: string; pages: LessonLearningPage[] };
export type LessonReviewInput = { collectionId: string; answerId: string; version: number; approved: boolean; feedback: string };
export type LessonActivity = {
  lessonId: string;
  unitId: string;
  eventId: string;
  activeSeconds: number;
  explanationBlockId?: string;
};
export type LessonLearningAccess = {
  activity?: (input: LessonActivity) => Promise<void>;
  submit: (input: LessonAnswerInput) => Promise<LessonAnswer>;
  visit: (input: { lessonId: string; unitId: string }) => Promise<void>;
  /** 학생 상세 전용입니다. 전체 학생×페이지 조회는 요약 API로 대체되었습니다. */
  studentDetail: (collectionId: string, studentId: string, signal?: AbortSignal) => Promise<LessonLearningOverview>;
  summary: (input: LearningSummaryQuery, signal?: AbortSignal) => Promise<LessonLearningSummary>;
  reviewQueue: (input: LessonReviewQueueQuery, signal?: AbortSignal) => Promise<LessonListPage<LessonReviewQueueItem>>;
  review: (input: LessonReviewInput) => Promise<LessonAnswer>;
};
