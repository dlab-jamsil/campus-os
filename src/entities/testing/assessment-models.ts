export type AssessmentQuestionType = "MULTIPLE_CHOICE" | "SHORT_TEXT" | "CODE";
export type AssessmentGradingMethod = "AUTOMATIC" | "MANUAL";

export type AssessmentOption = { id: string | null; content: string; order: number; correct?: boolean };
export type AssessmentQuestion = {
  id: string | null;
  type: AssessmentQuestionType;
  prompt: string;
  order: number;
  points: number;
  starterCode: string | null;
  referenceAnswer?: string | null;
  gradingMethod: AssessmentGradingMethod;
  options: AssessmentOption[];
};
export type AssessmentBand = { id: string | null; minimumPercentage: number; recommendedStageId: string };
export type AssessmentVersion = {
  id: string;
  number: number;
  title: string;
  description: string | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  targetStageId: string | null;
  durationMinutes: number | null;
  publishedAt: string | null;
  version: number;
  questions: AssessmentQuestion[];
  bands: AssessmentBand[];
};
export type ManagedAssessment = {
  id: string;
  courseId: string;
  title: string;
  description: string | null;
  active: boolean;
  version: number;
  draft: AssessmentVersion | null;
  published: AssessmentVersion | null;
  versions: AssessmentVersion[];
};
export type AssessmentDraftInput = {
  courseId: string;
  title: string;
  description: string | null;
  targetStageId: string | null;
  durationMinutes: number;
  version: number | null;
  draftVersion: number | null;
  questions: AssessmentQuestion[];
  bands: AssessmentBand[];
};

export type AssessmentSummary = { id: string; courseId: string; title: string; description: string | null };
export type AssessmentAssignment = {
  score?: number | null; maximumScore?: number | null; recommendedStageId?: string | null; recommendedNodeId?: string | null; recommendedNodeName?: string | null; submittedAt?: string | null;
  id: string;
  assessmentId: string;
  assessmentTitle: string;
  assessmentDescription: string | null;
  studentId: string;
  status: "ASSIGNED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED" | "EXPIRED";
  assignedAt: string;
  availableFrom: string | null;
  dueAt: string | null;
  durationMinutes: number | null;
  questionCount: number | null;
  attemptId: string | null;
  attemptStatus: AssessmentAttempt["status"] | null;
  startedAt: string | null;
  expiresAt: string | null;
  remainingSeconds: number;
  version: number;
};
export type AssessmentDetail = AssessmentSummary & {
  assessmentVersionId: string;
  versionNumber: number;
  durationMinutes: number | null;
  questions: AssessmentQuestion[];
};
export type AssessmentAnswer = {
  questionId: string;
  selectedOptionId: string | null;
  textAnswer: string | null;
  codeAnswer: string | null;
  gradingStatus: "PENDING" | "AUTO_GRADED" | "REVIEW_REQUIRED" | "MANUALLY_GRADED";
  correct: boolean | null;
  awardedPoints: number | null;
};
export type AssessmentAnswerInput = {
  questionId: string;
  selectedOptionId: string | null;
  textAnswer: string | null;
  codeAnswer: string | null;
};
export type AssessmentAttempt = {
  id: string;
  assessmentId: string;
  assignmentId: string | null;
  studentId: string;
  status: "IN_PROGRESS" | "SUBMITTED" | "REVIEW_REQUIRED" | "GRADED" | "EXPIRED";
  score: number | null;
  maximumScore: number | null;
  recommendedStageId: string | null;
  startedAt: string | null;
  expiresAt: string | null;
  remainingSeconds: number;
  submittedAt: string | null;
  version: number;
  answers: AssessmentAnswer[];
};
