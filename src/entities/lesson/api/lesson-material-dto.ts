import { lessonTypes as pageTypes, type LessonPageSettings } from "../page-settings";
import { parseLessonBlocks } from "../block-schema";
import type { LessonAnswerRule } from "../learning";
import { parseLessonAnswer } from "./lesson-learning-repository";
import type { LessonContentBlock, LessonGradingRule } from "../../models";
import {
  WireContractError, asArray, asBoolean, asEnum, asId, asInteger, asNonNegativeInteger,
  asIsoInstant, asNullableId, asNullableIsoInstant, asNullableString, asRecord, asString, parsePageFields,
} from "../../../shared/api/wire-contract";

export const lessonTypes = ["DOCUMENT", "EXTERNAL"] as const;
export const lessonAudiences = ["STUDENT", "INSTRUCTOR"] as const;
export const attachmentTypes = ["LINK", "FILE"] as const;

export type LessonTypeDto = (typeof lessonTypes)[number];
export type LessonAudienceDto = (typeof lessonAudiences)[number];
export type AttachmentTypeDto = (typeof attachmentTypes)[number];

export type LessonAttachmentDto = {
  id: number; type: AttachmentTypeDto; name: string; url: string; sequence: number;
  visibility: LessonAudienceDto; originalFileName: string | null; contentType: string | null; sizeBytes: number | null;
  uploadId: number | null;
};
export const lessonAttachmentUploadStatuses = ["PENDING", "COMPLETED", "ATTACHED", "ORPHANED", "DELETED"] as const;
export type LessonAttachmentUploadDto = {
  id: number;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
  status: (typeof lessonAttachmentUploadStatuses)[number];
  uploadUrl: string | null;
  uploadMethod: string | null;
  requiredHeaders: Record<string, string>;
  expiresAt: string;
};
export type LessonUnitDto = {
  settings?: LessonPageSettings;
  studyOptions?: import("../page-settings").LessonStudyOptions;
  answerRules?: LessonAnswerRule[] | null;
  id: number; sequence: number; title: string; content: string | null;
  contentSchemaVersion: 1 | null; contentBlocks: LessonContentBlock[] | null; attachments: LessonAttachmentDto[];
  gradingRules: LessonGradingRule[] | null;
};
export type LessonDto = {
  id: number; courseId: number | null; title: string; description: string | null; type: LessonTypeDto;
  externalUrl: string | null; audience: LessonAudienceDto; version: number;
  stageIds: number[]; classIds: number[]; tags: string[]; units: LessonUnitDto[];
};
export type LessonPageDto = { content: LessonDto[]; page: number; size: number; totalElements: number; totalPages: number };
export type LessonCollectionDto = {
  published: boolean; allStudents?: boolean;
  id: number; courseId: number | null; title: string; summary: string | null; displayOrder: number; version: number;
  items: { id: number; sequence: number; lessonId: number; title: string; audience: LessonAudienceDto }[];
};
export type LessonCollectionPageDto = { content: LessonCollectionDto[]; page: number; size: number; totalElements: number; totalPages: number };
export type ClassLessonAssignmentDto = { classId: number; courseId: number; lessonIds: number[] };
export type LessonCollectionClassAssignmentDto = { collectionId: number; courseId: number | null; version: number; classIds: number[]; partialClassIds: number[] };

const nullableNonNegativeInteger = (value: unknown, path: string) => value === null ? null : asNonNegativeInteger(value, path);
const parseIdList = (value: unknown, path: string) => asArray(value, path).map((item, index) => asId(item, `${path}[${index}]`));
const parseTextList = (value: unknown, path: string) => asArray(value, path).map((item, index) => asString(item, `${path}[${index}]`));
const parseStringRecord = (value: unknown, path: string) => Object.fromEntries(
  Object.entries(asRecord(value, path)).map(([key, item]) => [key, asString(item, `${path}.${key}`)]),
);


const parseGradingRules = (value: unknown, path: string): LessonUnitDto["gradingRules"] => {
  if (value === null || value === undefined) return null;
  return asArray(value, path).map((rawRule, ruleIndex) => {
    const rulePath = `${path}[${ruleIndex}]`;
    const rule = asRecord(rawRule, rulePath);
    return {
      ...(rule.comparison === undefined ? {} : { comparison: asEnum(rule.comparison, ["EXACT", "OUTPUT_CONTAINS", "CODE_LINES"] as const, `${rulePath}.comparison`) }),
      blockId: asString(rule.blockId, `${rulePath}.blockId`),
      tests: asArray(rule.tests, `${rulePath}.tests`).map((rawTest, testIndex) => {
        const testPath = `${rulePath}.tests[${testIndex}]`;
        const test = asRecord(rawTest, testPath);
        return {
          input: test.input === undefined ? "" : asString(test.input, `${testPath}.input`),
          expectedOutput: asString(test.expectedOutput, `${testPath}.expectedOutput`),
        };
      }),
    };
  });
};

const parseAttachment = (value: unknown, path: string): LessonAttachmentDto => {
  const item = asRecord(value, path);
  return {
    id: asId(item.id, `${path}.id`), type: asEnum(item.type, attachmentTypes, `${path}.type`),
    name: asString(item.name, `${path}.name`), url: asString(item.url, `${path}.url`),
    sequence: asId(item.sequence, `${path}.sequence`), visibility: asEnum(item.visibility, lessonAudiences, `${path}.visibility`),
    originalFileName: asNullableString(item.originalFileName, `${path}.originalFileName`),
    contentType: asNullableString(item.contentType, `${path}.contentType`),
    sizeBytes: nullableNonNegativeInteger(item.sizeBytes, `${path}.sizeBytes`),
    uploadId: asNullableId(item.uploadId, `${path}.uploadId`),
  };
};

export const parseLessonAttachmentUploadDto = (value: unknown, path = "response"): LessonAttachmentUploadDto => {
  const item = asRecord(value, path);
  return {
    id: asId(item.id, `${path}.id`),
    originalFileName: asString(item.originalFileName, `${path}.originalFileName`),
    contentType: asString(item.contentType, `${path}.contentType`),
    sizeBytes: asId(item.sizeBytes, `${path}.sizeBytes`),
    status: asEnum(item.status, lessonAttachmentUploadStatuses, `${path}.status`),
    uploadUrl: asNullableString(item.uploadUrl, `${path}.uploadUrl`),
    uploadMethod: asNullableString(item.uploadMethod, `${path}.uploadMethod`),
    requiredHeaders: parseStringRecord(item.requiredHeaders, `${path}.requiredHeaders`),
    expiresAt: asIsoInstant(item.expiresAt, `${path}.expiresAt`),
  };
};

function parseStudyOptions(value: unknown, path: string) {
  const options = asRecord(value, path);
  return {
    showExercisesImmediately: asBoolean(options.showExercisesImmediately, path + ".showExercisesImmediately"),
    allowExampleRun: asBoolean(options.allowExampleRun, path + ".allowExampleRun"),
    allowExampleEdit: asBoolean(options.allowExampleEdit, path + ".allowExampleEdit"),
    openOnReview: asBoolean(options.openOnReview, path + ".openOnReview"),
  };
}

const parsePageSettings = (value: unknown, path: string): LessonPageSettings | undefined => {
  if (value == null) return undefined;
  const settings = asRecord(value, path);
  return { subtitle: asString(settings.subtitle, path+".subtitle"),
    lessonType: asEnum(settings.lessonType, pageTypes, path+".lessonType"),
    graded: asBoolean(settings.graded,path+".graded") };
};

const parseUnit = (value: unknown, path: string): LessonUnitDto => {
  const item = asRecord(value, path);
  const schema = item.contentSchemaVersion === null ? null : asInteger(item.contentSchemaVersion, `${path}.contentSchemaVersion`);
  if (schema !== null && schema !== 1) throw new WireContractError(`${path}.contentSchemaVersion`, "1 | null");
  const contentBlocks = parseLessonBlocks(item.contentBlocks, `${path}.contentBlocks`);
  if ((schema === null) !== (contentBlocks === null)) throw new WireContractError(path, "contentSchemaVersion and contentBlocks together");
  return {
    ...(item.studyOptions == null ? {} : { studyOptions: parseStudyOptions(item.studyOptions, path + ".studyOptions") }),
    ...(item.settings == null ? {} : {settings: parsePageSettings(item.settings,path+".settings")}),
    id: asId(item.id, `${path}.id`), sequence: asId(item.sequence, `${path}.sequence`),
    title: asString(item.title, `${path}.title`), content: asNullableString(item.content, `${path}.content`),
    answerRules: item.answerRules == null ? null : asArray(item.answerRules, "answerRules").map(raw => { const rule = asRecord(raw); return { blockId: asString(rule.blockId, "blockId"), acceptedAnswers: parseTextList(rule.acceptedAnswers, "acceptedAnswers"), ...(rule.compactText === undefined ? {} : {compactText:asBoolean(rule.compactText,"compactText")}), caseSensitive: asBoolean(rule.caseSensitive, "caseSensitive") }; }),
    contentSchemaVersion: schema, contentBlocks, gradingRules: parseGradingRules(item.gradingRules, `${path}.gradingRules`),
    attachments: asArray(item.attachments, `${path}.attachments`).map((attachment, index) => parseAttachment(attachment, `${path}.attachments[${index}]`)),
  };
};

const completionTypes = ["READING", "SUBMISSION", "QUESTIONS"] as const;
const progressResults = ["CORRECT", "INCORRECT", "EXECUTION_ERROR", "READ"] as const;

export const parseLessonProgressDto = (value: unknown) => {
  const item = asRecord(value);
  return {
    lessonId: asId(item.lessonId, "response.lessonId"),
    units: asArray(item.units, "response.units").map((rawUnit, index) => {
      const path = `response.units[${index}]`;
      const unit = asRecord(rawUnit, path);
      const last=unit.lastSubmission==null?null:asRecord(unit.lastSubmission, path+".lastSubmission");
      return {
        ...(unit.graded === undefined ? {} : {graded: asBoolean(unit.graded, path+".graded")}),
        ...(unit.score === undefined ? {} : {score: unit.score === null ? null : asNonNegativeInteger(unit.score,path+".score")}),
        answers: unit.answers === undefined ? [] : asArray(unit.answers, "answers").map(parseLessonAnswer),
        ...(last ? {lastSubmission:{message:asString(last.message,path+".lastSubmission.message"),submittedAt:asString(last.submittedAt,path+".lastSubmission.submittedAt")}} : {}),
        visitedAt: unit.visitedAt === undefined ? null : asNullableIsoInstant(unit.visitedAt, "visitedAt"),
        unitId: asId(unit.unitId, `${path}.unitId`),
        sequence: asId(unit.sequence, `${path}.sequence`),
        attemptCount: asNonNegativeInteger(unit.attemptCount, `${path}.attemptCount`),
        finalResult: unit.finalResult === null ? null : asEnum(unit.finalResult, progressResults, `${path}.finalResult`),
        completedAt: asNullableIsoInstant(unit.completedAt, `${path}.completedAt`),
        canProceed: asBoolean(unit.canProceed, `${path}.canProceed`),
        completionType: asEnum(unit.completionType, completionTypes, `${path}.completionType`),
        correctSubmissionBlockIds: unit.correctSubmissionBlockIds === undefined ? undefined : parseTextList(unit.correctSubmissionBlockIds, `${path}.correctSubmissionBlockIds`),
        guideAvailable: unit.guideAvailable === true,
        latestCorrectSubmissionBlockIds: unit.latestCorrectSubmissionBlockIds === undefined ? undefined : parseTextList(unit.latestCorrectSubmissionBlockIds, `${path}.latestCorrectSubmissionBlockIds`),
        readyQuestionBlockIds: unit.readyQuestionBlockIds === undefined ? undefined : asArray(unit.readyQuestionBlockIds, `${path}.readyQuestionBlockIds`).map((id, i) => asString(id, `${path}.readyQuestionBlockIds[${i}]`)),
        submissionBlockIds: asArray(unit.submissionBlockIds, `${path}.submissionBlockIds`).map((blockId, blockIndex) => asString(blockId, `${path}.submissionBlockIds[${blockIndex}]`)),
      };
    }),
  };
};

export const parseLessonSubmissionDto = (value: unknown) => {
  const item = asRecord(value);
  return {
    submissionId: asString(item.submissionId, "response.submissionId"),
    unitId: asId(item.unitId, "response.unitId"),
    attemptCount: asNonNegativeInteger(item.attemptCount, "response.attemptCount"),
    executionSuccess: asBoolean(item.executionSuccess, "response.executionSuccess"),
    correct: asBoolean(item.correct, "response.correct"),
    message: asString(item.message, "response.message"),
    output: asString(item.output, "response.output"),
    submittedAt: asIsoInstant(item.submittedAt, "response.submittedAt"),
    completedAt: asNullableIsoInstant(item.completedAt, "response.completedAt"),
    nextUnitAvailable: asBoolean(item.nextUnitAvailable, "response.nextUnitAvailable"),
  };
};

export const parseLessonDto = (value: unknown, path = "response"): LessonDto => {
  const item = asRecord(value, path);
  const type = asEnum(item.type, lessonTypes, `${path}.type`);
  const units = asArray(item.units, `${path}.units`).map((unit, index) => parseUnit(unit, `${path}.units[${index}]`));
  // The read API permits empty document chapters, including legacy drafts.
  if (type === "EXTERNAL" && units.length !== 0) throw new WireContractError(`${path}.units`, "empty array for EXTERNAL lesson");
  if (new Set(units.map((unit) => unit.id)).size !== units.length) throw new WireContractError(`${path}.units`, "units with unique IDs");
  if (new Set(units.map((unit) => unit.sequence)).size !== units.length) throw new WireContractError(`${path}.units`, "units with unique sequences");
  return {
    id: asId(item.id, `${path}.id`), courseId: asNullableId(item.courseId, `${path}.courseId`),
    title: asString(item.title, `${path}.title`), description: asNullableString(item.description, `${path}.description`), type,
    externalUrl: asNullableString(item.externalUrl, `${path}.externalUrl`), audience: asEnum(item.audience, lessonAudiences, `${path}.audience`),
    version: asNonNegativeInteger(item.version, `${path}.version`), stageIds: parseIdList(item.stageIds, `${path}.stageIds`),
    classIds: parseIdList(item.classIds, `${path}.classIds`), tags: parseTextList(item.tags, `${path}.tags`), units,
  };
};

export const parseLessonPageDto = (value: unknown): LessonPageDto => {
  const item = asRecord(value);
  return { content: asArray(item.content, "response.content").map((lesson, index) => parseLessonDto(lesson, `response.content[${index}]`)), ...parsePageFields(item, "response") };
};

export const parseLessonCollectionDto = (value: unknown, path = "response"): LessonCollectionDto => {
  const item = asRecord(value, path);
  return {
    allStudents: item.allStudents === true, published: item.published === undefined ? true : asBoolean(item.published, `${path}.published`),
    id: asId(item.id, `${path}.id`), courseId: asNullableId(item.courseId, `${path}.courseId`), title: asString(item.title, `${path}.title`),
    summary: asNullableString(item.summary, `${path}.summary`), displayOrder: asNonNegativeInteger(item.displayOrder, `${path}.displayOrder`),
    version: asNonNegativeInteger(item.version, `${path}.version`),
    items: asArray(item.items, `${path}.items`).map((raw, index) => { const child = asRecord(raw, `${path}.items[${index}]`); return {
      id: asId(child.id, `${path}.items[${index}].id`), sequence: asId(child.sequence, `${path}.items[${index}].sequence`),
      lessonId: asId(child.lessonId, `${path}.items[${index}].lessonId`), title: asString(child.title, `${path}.items[${index}].title`),
      audience: asEnum(child.audience, lessonAudiences, `${path}.items[${index}].audience`),
    }; }),
  };
};

export const parseLessonCollectionPageDto = (value: unknown): LessonCollectionPageDto => {
  const item = asRecord(value);
  return { content: asArray(item.content, "response.content").map((collection, index) => parseLessonCollectionDto(collection, `response.content[${index}]`)), ...parsePageFields(item, "response") };
};

export const parseClassLessonAssignmentDto = (value: unknown, path = "response"): ClassLessonAssignmentDto => {
  const item = asRecord(value, path);
  return {
    classId: asId(item.classId, `${path}.classId`),
    courseId: asId(item.courseId, `${path}.courseId`),
    lessonIds: parseIdList(item.lessonIds, `${path}.lessonIds`),
  };
};

export const parseLessonCollectionClassAssignmentDto = (value: unknown, path = "response"): LessonCollectionClassAssignmentDto => {
  const item = asRecord(value, path);
  return {
    collectionId: asId(item.collectionId, `${path}.collectionId`),
    courseId: asNullableId(item.courseId, `${path}.courseId`),
    version: asNonNegativeInteger(item.version, `${path}.version`),
    classIds: parseIdList(item.classIds, `${path}.classIds`),
    partialClassIds: parseIdList(item.partialClassIds, `${path}.partialClassIds`),
  };
};
