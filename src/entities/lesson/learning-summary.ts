// BE #423 학습 현황 요약과 검토 대기 답안 큐의 도메인 타입입니다. 비율은 모두 0~1 소수입니다.
export type LessonListPage<T> = { content: T[]; page: number; size: number; totalElements: number; totalPages: number };
export type LearningRisk = "NOT_STARTED" | "STALLED" | "LOW_PROGRESS";
export type LearningSort = "RISK" | "NAME" | "PROGRESS_ASC" | "PROGRESS_DESC";
export type LearningTotals = { targetStudentCount: number; unitCompletionRate: number; learningStudentCount: number; notStartedCount: number; pendingReviewCount: number };
export type LearningChapterSummary = { targetStudentCount?: number | null; inProgressStudentCount?: number | null; completedStudentCount?: number | null; chapterId: string; sequence: number; title: string; unitCount: number; practiceCount: number; quizCount: number; published: boolean; completionRate: number; pendingReviewCount: number };
export type LearningChapterProgress = { chapterId: string; completionRate: number; pendingReview: boolean };
export type LearningStalledAt = { chapterId: string; chapterTitle: string; unitId: string; unitTitle: string };
export type LearningStudentRow = {
  studentId: string; name: string; className: string;
  completedUnitCount: number; totalUnitCount: number; progressRate: number; lastLearnedAt: string | null;
  risk: LearningRisk | null; stalledAt: LearningStalledAt | null; pendingReviewCount: number;
  chapterProgress: LearningChapterProgress[];
};
export type LessonLearningSummary = {
  totals: LearningTotals;
  chapters: LearningChapterSummary[];
  students: LessonListPage<LearningStudentRow>;
  attentionStudents: { content: LearningStudentRow[]; totalElements: number };
};
export type LearningSummaryQuery = { collectionId: string; classId: string; query: string; sort: LearningSort; page: number; size: number };
export type LessonReviewQueueItem = {
  answerId: string; collectionId: string; collectionTitle: string; lessonId: string; unitId: string;
  chapterTitle: string; unitTitle: string; answerType: string; studentId: string; studentName: string;
  className: string; submittedAt: string; version: number;
};
/** collectionId가 null이면 담당 범위 전체 큐입니다(교안 목록의 처리할 것). */
export type LessonReviewQueueQuery = { collectionId: string | null; classId: string; page: number; size: number };
