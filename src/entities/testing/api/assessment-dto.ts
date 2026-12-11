import {
  asArray, asBoolean, asEnum, asId, asInteger, asIsoInstant, asNullableId, asNullableIsoInstant,
  asNullableString, asNonNegativeInteger, asRecord, asString,
} from "../../../shared/api/wire-contract";
import type {
  AssessmentAnswer, AssessmentAssignment, AssessmentAttempt, AssessmentBand, AssessmentDetail, AssessmentOption,
  AssessmentQuestion, AssessmentVersion, ManagedAssessment,
} from "../assessment-models";

const questionTypes = ["MULTIPLE_CHOICE", "SHORT_TEXT", "CODE"] as const;
const gradingMethods = ["AUTOMATIC", "MANUAL"] as const;
const versionStatuses = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
const attemptStatuses = ["IN_PROGRESS", "SUBMITTED", "REVIEW_REQUIRED", "GRADED", "EXPIRED"] as const;
const assignmentStatuses = ["ASSIGNED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "EXPIRED"] as const;
const gradingStatuses = ["PENDING", "AUTO_GRADED", "REVIEW_REQUIRED", "MANUALLY_GRADED"] as const;
const nullableInteger = (value: unknown, path: string) => value === null ? null : asInteger(value, path);
const nullableBoolean = (value: unknown, path: string) => value === null ? null : asBoolean(value, path);

const option = (value: unknown, path: string, authoring: boolean): AssessmentOption => {
  const row = asRecord(value, path);
  const mapped: AssessmentOption = { id: asNullableId(row.id, `${path}.id`)?.toString() ?? null, content: asString(row.content, `${path}.content`), order: asNonNegativeInteger(row.order, `${path}.order`) };
  if (authoring) mapped.correct = asBoolean(row.correct, `${path}.correct`);
  return mapped;
};
const question = (value: unknown, path: string, authoring: boolean): AssessmentQuestion => {
  const row = asRecord(value, path);
  const mapped: AssessmentQuestion = {
    id: asNullableId(row.id, `${path}.id`)?.toString() ?? null,
    type: asEnum(row.type, questionTypes, `${path}.type`), prompt: asString(row.prompt, `${path}.prompt`),
    order: asNonNegativeInteger(row.order, `${path}.order`), points: asNonNegativeInteger(row.points, `${path}.points`),
    starterCode: asNullableString(row.starterCode, `${path}.starterCode`),
    gradingMethod: asEnum(row.gradingMethod, gradingMethods, `${path}.gradingMethod`),
    options: asArray(row.options, `${path}.options`).map((item, index) => option(item, `${path}.options[${index}]`, authoring)),
  };
  if (authoring) mapped.referenceAnswer = asNullableString(row.referenceAnswer, `${path}.referenceAnswer`);
  return mapped;
};
const band = (value: unknown, path: string): AssessmentBand => {
  const row = asRecord(value, path);
  return { id: asNullableId(row.id, `${path}.id`)?.toString() ?? null, minimumPercentage: asNonNegativeInteger(row.minimumPercentage, `${path}.minimumPercentage`), recommendedStageId: String(asId(row.recommendedStageId, `${path}.recommendedStageId`)) };
};
const assessmentVersion = (value: unknown, path: string): AssessmentVersion => {
  const row = asRecord(value, path);
  return {
    id: String(asId(row.id, `${path}.id`)), number: asNonNegativeInteger(row.number, `${path}.number`),
    title: asString(row.title, `${path}.title`), description: asNullableString(row.description, `${path}.description`),
    status: asEnum(row.status, versionStatuses, `${path}.status`), targetStageId: asNullableId(row.targetStageId, `${path}.targetStageId`)?.toString() ?? null,
    durationMinutes: nullableInteger(row.durationMinutes, `${path}.durationMinutes`), publishedAt: asNullableIsoInstant(row.publishedAt, `${path}.publishedAt`),
    version: asNonNegativeInteger(row.version, `${path}.version`),
    questions: asArray(row.questions, `${path}.questions`).map((item, index) => question(item, `${path}.questions[${index}]`, true)),
    bands: asArray(row.bands, `${path}.bands`).map((item, index) => band(item, `${path}.bands[${index}]`)),
  };
};
const nullableVersion = (value: unknown, path: string) => value === null ? null : assessmentVersion(value, path);

export const parseManagedAssessment = (value: unknown, path = "response"): ManagedAssessment => {
  const row = asRecord(value, path);
  return {
    id: String(asId(row.id, `${path}.id`)), courseId: String(asId(row.courseId, `${path}.courseId`)),
    title: asString(row.title, `${path}.title`), description: asNullableString(row.description, `${path}.description`), active: asBoolean(row.active, `${path}.active`),
    version: asNonNegativeInteger(row.version, `${path}.version`), draft: nullableVersion(row.draft, `${path}.draft`), published: nullableVersion(row.published, `${path}.published`),
    versions: asArray(row.versions, `${path}.versions`).map((item, index) => assessmentVersion(item, `${path}.versions[${index}]`)),
  };
};
export const parseManagedAssessments = (value: unknown) => asArray(value, "response").map((item, index) => parseManagedAssessment(item, `response[${index}]`));

export const parseAssessmentDetail = (value: unknown): AssessmentDetail => {
  const row = asRecord(value);
  return { id: String(asId(row.id, "response.id")), courseId: String(asId(row.courseId, "response.courseId")), title: asString(row.title, "response.title"), description: asNullableString(row.description, "response.description"), assessmentVersionId: String(asId(row.assessmentVersionId, "response.assessmentVersionId")), versionNumber: asNonNegativeInteger(row.versionNumber, "response.versionNumber"), durationMinutes: nullableInteger(row.durationMinutes, "response.durationMinutes"), questions: asArray(row.questions, "response.questions").map((item, index) => question(item, `response.questions[${index}]`, false)) };
};

const answer = (value: unknown, path: string): AssessmentAnswer => {
  const row = asRecord(value, path);
  return { questionId: String(asId(row.questionId, `${path}.questionId`)), selectedOptionId: asNullableId(row.selectedOptionId, `${path}.selectedOptionId`)?.toString() ?? null, textAnswer: asNullableString(row.textAnswer, `${path}.textAnswer`), codeAnswer: asNullableString(row.codeAnswer, `${path}.codeAnswer`), gradingStatus: asEnum(row.gradingStatus, gradingStatuses, `${path}.gradingStatus`), correct: nullableBoolean(row.correct, `${path}.correct`), awardedPoints: nullableInteger(row.awardedPoints, `${path}.awardedPoints`) };
};
export const parseAssessmentAttempt = (value: unknown, path = "response"): AssessmentAttempt => {
  const row = asRecord(value, path);
  return { id: String(asId(row.id, `${path}.id`)), assessmentId: String(asId(row.assessmentId, `${path}.assessmentId`)), assignmentId: asNullableId(row.assignmentId, `${path}.assignmentId`)?.toString() ?? null, studentId: String(asId(row.studentId, `${path}.studentId`)), status: asEnum(row.status, attemptStatuses, `${path}.status`), score: nullableInteger(row.score, `${path}.score`), maximumScore: nullableInteger(row.maximumScore, `${path}.maximumScore`), recommendedStageId: asNullableId(row.recommendedStageId, `${path}.recommendedStageId`)?.toString() ?? null, startedAt: asNullableIsoInstant(row.startedAt, `${path}.startedAt`), expiresAt: asNullableIsoInstant(row.expiresAt, `${path}.expiresAt`), remainingSeconds: asNonNegativeInteger(row.remainingSeconds, `${path}.remainingSeconds`), submittedAt: asNullableIsoInstant(row.submittedAt, `${path}.submittedAt`), version: asNonNegativeInteger(row.version, `${path}.version`), answers: asArray(row.answers, `${path}.answers`).map((item, index) => answer(item, `${path}.answers[${index}]`)) };
};
export const parseAssessmentAttempts = (value: unknown) => asArray(value, "response").map((item, index) => parseAssessmentAttempt(item, `response[${index}]`));

const assessmentAssignment = (value: unknown, path: string): AssessmentAssignment => {
  const row = asRecord(value, path);
  return {
    recommendedNodeId: asNullableString(row.recommendedNodeId ?? null, `${path}.recommendedNodeId`),
    recommendedNodeName: asNullableString(row.recommendedNodeName ?? null, `${path}.recommendedNodeName`),
    score: nullableInteger(row.score ?? null, `${path}.score`), maximumScore: nullableInteger(row.maximumScore ?? null, `${path}.maximumScore`), recommendedStageId: asNullableId(row.recommendedStageId ?? null, `${path}.recommendedStageId`)?.toString() ?? null, submittedAt: asNullableIsoInstant(row.submittedAt ?? null, `${path}.submittedAt`),
    id: String(asId(row.id, `${path}.id`)), assessmentId: String(asId(row.assessmentId, `${path}.assessmentId`)), assessmentTitle: asString(row.assessmentTitle, `${path}.assessmentTitle`), assessmentDescription: asNullableString(row.assessmentDescription, `${path}.assessmentDescription`), studentId: String(asId(row.studentId, `${path}.studentId`)), status: asEnum(row.status, assignmentStatuses, `${path}.status`), assignedAt: asIsoInstant(row.assignedAt, `${path}.assignedAt`), availableFrom: asNullableIsoInstant(row.availableFrom, `${path}.availableFrom`), dueAt: asNullableIsoInstant(row.dueAt, `${path}.dueAt`), durationMinutes: nullableInteger(row.durationMinutes, `${path}.durationMinutes`), questionCount: row.questionCount == null ? null : asNonNegativeInteger(row.questionCount, `${path}.questionCount`), attemptId: asNullableId(row.attemptId, `${path}.attemptId`)?.toString() ?? null, attemptStatus: row.attemptStatus === null ? null : asEnum(row.attemptStatus, attemptStatuses, `${path}.attemptStatus`), startedAt: asNullableIsoInstant(row.startedAt, `${path}.startedAt`), expiresAt: asNullableIsoInstant(row.expiresAt, `${path}.expiresAt`), remainingSeconds: asNonNegativeInteger(row.remainingSeconds, `${path}.remainingSeconds`), version: asNonNegativeInteger(row.version, `${path}.version`),
  };
};
export const parseAssessmentAssignment = (value: unknown) => assessmentAssignment(value, "response");
export const parseAssessmentAssignments = (value: unknown) => asArray(value, "response").map((item, index) => assessmentAssignment(item, `response[${index}]`));
