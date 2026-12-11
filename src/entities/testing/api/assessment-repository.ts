import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import type { AssessmentAnswerInput, AssessmentDraftInput, AssessmentQuestion } from "../assessment-models";
import { parseAssessmentAssignment, parseAssessmentAssignments, parseAssessmentAttempt, parseAssessmentAttempts, parseAssessmentDetail, parseManagedAssessment, parseManagedAssessments } from "./assessment-dto";

export type AssessmentRequester = { request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> };
const questionBody = (question: AssessmentQuestion) => ({
  type: question.type, prompt: question.prompt, order: question.order, points: question.points,
  starterCode: question.starterCode, referenceAnswer: question.referenceAnswer ?? null,
  gradingMethod: question.type === "CODE" ? "MANUAL" : question.gradingMethod,
  options: question.options.map((option) => ({ content: option.content, order: option.order, correct: option.correct ?? false })),
});
const draftBody = (input: AssessmentDraftInput) => ({
  courseId: Number(input.courseId), title: input.title, description: input.description,
  targetStageId: input.targetStageId ? Number(input.targetStageId) : null, durationMinutes: input.durationMinutes,
  version: input.version, draftVersion: input.draftVersion, questions: input.questions.map(questionBody),
  bands: input.bands.map((band) => ({ minimumPercentage: band.minimumPercentage, recommendedStageId: Number(band.recommendedStageId) })),
});

export const getManagedAssessments = async (requester: AssessmentRequester, signal?: AbortSignal) => parseManagedAssessments((await requester.request("/v1/assessments/manage", { signal })).data);
export const getManagedAssessment = async (requester: AssessmentRequester, assessmentId: string, signal?: AbortSignal) => parseManagedAssessment((await requester.request(`/v1/assessments/${encodeURIComponent(assessmentId)}/manage`, { signal })).data);
export const createAssessment = async (requester: AssessmentRequester, input: AssessmentDraftInput) => parseManagedAssessment((await requester.request("/v1/assessments", { method: "POST", body: draftBody(input) })).data);
export const saveAssessmentDraft = async (requester: AssessmentRequester, assessmentId: string, input: AssessmentDraftInput) => parseManagedAssessment((await requester.request(`/v1/assessments/${encodeURIComponent(assessmentId)}/draft`, { method: "PUT", body: draftBody(input) })).data);
export const publishAssessment = async (requester: AssessmentRequester, input: { assessmentId: string; assessmentVersionId: string; version: number; draftVersion: number }) => parseManagedAssessment((await requester.request(`/v1/assessments/${encodeURIComponent(input.assessmentId)}/publish`, { method: "POST", body: { assessmentVersionId: Number(input.assessmentVersionId), version: input.version, draftVersion: input.draftVersion } })).data);
export const deactivateAssessment = async (requester: AssessmentRequester, assessmentId: string, version: number) => { await requester.request(`/v1/assessments/${encodeURIComponent(assessmentId)}?version=${version}`, { method: "DELETE" }); };

export const getMyAssessmentAssignments = async (requester: AssessmentRequester, signal?: AbortSignal) => parseAssessmentAssignments((await requester.request("/v1/assessments/assignments/mine", { signal })).data);
export const getStudentAssessmentAssignments = async (requester: AssessmentRequester, studentId: string, signal?: AbortSignal) => parseAssessmentAssignments((await requester.request(`/v1/assessments/assignments/students/${encodeURIComponent(studentId)}`, { signal })).data);
export const assignAssessment = async (requester: AssessmentRequester, input: { assessmentId: string; studentId: string; availableFrom?: string | null; dueAt?: string | null }) => parseAssessmentAssignment((await requester.request(`/v1/assessments/${encodeURIComponent(input.assessmentId)}/assignments`, { method: "POST", body: { studentId: Number(input.studentId), availableFrom: input.availableFrom ?? null, dueAt: input.dueAt ?? null } })).data);
export const getAssessmentDetail = async (requester: AssessmentRequester, assessmentId: string, signal?: AbortSignal) => parseAssessmentDetail((await requester.request(`/v1/assessments/${encodeURIComponent(assessmentId)}`, { signal })).data);
export const startAssessment = async (requester: AssessmentRequester, assessmentId: string, studentId?: string | null) => parseAssessmentAttempt((await requester.request(`/v1/assessments/${encodeURIComponent(assessmentId)}/attempts`, { method: "POST", body: studentId ? { studentId: Number(studentId) } : undefined })).data);
export const getAssessmentAttempt = async (requester: AssessmentRequester, attemptId: string, signal?: AbortSignal) => parseAssessmentAttempt((await requester.request(`/v1/assessments/attempts/${encodeURIComponent(attemptId)}`, { signal })).data);
export const saveAssessmentAnswer = async (requester: AssessmentRequester, attemptId: string, input: { questionId: string; selectedOptionId?: string | null; textAnswer?: string | null; codeAnswer?: string | null; version: number }) => parseAssessmentAttempt((await requester.request(`/v1/assessments/attempts/${encodeURIComponent(attemptId)}/answer`, { method: "PUT", body: { questionId: Number(input.questionId), selectedOptionId: input.selectedOptionId ? Number(input.selectedOptionId) : null, textAnswer: input.textAnswer ?? null, codeAnswer: input.codeAnswer ?? null, version: input.version } })).data);
export const submitAssessment = async (requester: AssessmentRequester, attemptId: string, version: number, answers?: AssessmentAnswerInput[]) => parseAssessmentAttempt((await requester.request(`/v1/assessments/attempts/${encodeURIComponent(attemptId)}/submit`, { method: "POST", body: { version, answers: answers?.map((answer) => ({ questionId: Number(answer.questionId), selectedOptionId: answer.selectedOptionId ? Number(answer.selectedOptionId) : null, textAnswer: answer.textAnswer, codeAnswer: answer.codeAnswer })) } })).data);
export const getAssessmentReviews = async (requester: AssessmentRequester, signal?: AbortSignal) => parseAssessmentAttempts((await requester.request("/v1/assessments/attempts/reviews", { signal })).data);
export const reviewAssessmentAnswer = async (requester: AssessmentRequester, input: { attemptId: string; questionId: string; awardedPoints: number; correct: boolean | null; version: number }) => parseAssessmentAttempt((await requester.request(`/v1/assessments/attempts/${encodeURIComponent(input.attemptId)}/answers/${encodeURIComponent(input.questionId)}/review`, { method: "PUT", body: { awardedPoints: input.awardedPoints, correct: input.correct, version: input.version } })).data);
