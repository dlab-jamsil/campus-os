import { asArray, asEnum, asId, asInteger, asNonNegativeInteger, asRecord, asString } from "../../../shared/api/wire-contract";

export const courseCategories = ["BLOCK_CODING", "PYTHON", "PROJECT_OTHER"] as const;
export const courseStatuses = ["DRAFT", "ACTIVE", "INACTIVE"] as const;
export const trackStyles = ["GREEN", "BLUE", "VIOLET", "AMBER", "ROSE"] as const;
export const learningStageStatuses = ["COMPLETED", "CURRENT", "UPCOMING"] as const;

export type CourseCategoryDto = (typeof courseCategories)[number];
export type CourseStatusDto = (typeof courseStatuses)[number];
export type TrackStyleDto = (typeof trackStyles)[number];
export type LearningStageStatusDto = (typeof learningStageStatuses)[number];

export type CourseDto = {
  id: number; code: string; name: string; category: CourseCategoryDto; target: string;
  description: string; durationMinutes: number; status: CourseStatusDto; version: number;
};
export type NextTrackDto = { id: number; name: string };
export type StageDto = { id: number; courseId: number; courseName: string; description: string; sequence: number; version: number; status?: LearningStageStatusDto };
export type TrackDto = { id: number; name: string; description: string; order: number; style: TrackStyleDto; version: number; nextTracks: NextTrackDto[]; stages: StageDto[] };
export type ProgramDto = { id: number; name: string; description: string; order: number; version: number; tracks: TrackDto[] };
export type LearningProgressDto = { studentId: number; currentStage: StageReferenceDto | null; recommendedStage: StageReferenceDto | null; latestAttemptId: number | null; version: number; programs: ProgramDto[] };
export type StageReferenceDto = { id: number; trackId: number; trackName: string; courseId: number; courseName: string };

const nullableText = (value: unknown, path: string) => value === null ? "" : asString(value, path);
const nullableId = (value: unknown, path: string) => value === null ? null : asId(value, path);

export const parseCourseDto = (value: unknown, path = "response"): CourseDto => {
  const item = asRecord(value, path);
  return { id: asId(item.id, `${path}.id`), code: asString(item.code, `${path}.code`), name: asString(item.name, `${path}.name`), category: asEnum(item.category, courseCategories, `${path}.category`), target: nullableText(item.target, `${path}.target`), description: nullableText(item.description, `${path}.description`), durationMinutes: asInteger(item.durationMinutes, `${path}.durationMinutes`), status: asEnum(item.status, courseStatuses, `${path}.status`), version: asNonNegativeInteger(item.version, `${path}.version`) };
};
export const parseCourseListDto = (value: unknown) => asArray(value, "response").map((item, index) => parseCourseDto(item, `response[${index}]`));

const parseNextTrackDto = (value: unknown, path: string): NextTrackDto => { const item = asRecord(value, path); return { id: asId(item.id, `${path}.id`), name: asString(item.name, `${path}.name`) }; };
export const parseStageDto = (value: unknown, path = "response", requireStatus = false): StageDto => { const item = asRecord(value, path); return { id: asId(item.id, `${path}.id`), courseId: asId(item.courseId, `${path}.courseId`), courseName: asString(item.courseName, `${path}.courseName`), description: nullableText(item.description, `${path}.description`), sequence: asInteger(item.sequence, `${path}.sequence`), version: asNonNegativeInteger(item.version, `${path}.version`), ...(item.status === undefined && !requireStatus ? {} : { status: asEnum(item.status, learningStageStatuses, `${path}.status`) }) }; };
export const parseStageListDto = (value: unknown) => asArray(value, "response").map((item, index) => parseStageDto(item, `response[${index}]`));
export const parseTrackDto = (value: unknown, path = "response", requireStatus = false): TrackDto => { const item = asRecord(value, path); return { id: asId(item.id, `${path}.id`), name: asString(item.name, `${path}.name`), description: nullableText(item.description, `${path}.description`), order: asNonNegativeInteger(item.order, `${path}.order`), style: asEnum(item.style, trackStyles, `${path}.style`), version: asNonNegativeInteger(item.version, `${path}.version`), nextTracks: asArray(item.nextTracks, `${path}.nextTracks`).map((next, index) => parseNextTrackDto(next, `${path}.nextTracks[${index}]`)), stages: asArray(item.stages, `${path}.stages`).map((stage, index) => parseStageDto(stage, `${path}.stages[${index}]`, requireStatus)) }; };
export const parseTrackListDto = (value: unknown) => asArray(value, "response").map((item, index) => parseTrackDto(item, `response[${index}]`));

export const parseProgramDto = (value: unknown, path = "response", requireStatus = false): ProgramDto => { const item = asRecord(value, path); return { id: asId(item.id, `${path}.id`), name: asString(item.name, `${path}.name`), description: nullableText(item.description, `${path}.description`), order: asNonNegativeInteger(item.order, `${path}.order`), version: asNonNegativeInteger(item.version, `${path}.version`), tracks: asArray(item.tracks, `${path}.tracks`).map((track, index) => parseTrackDto(track, `${path}.tracks[${index}]`, requireStatus)) }; };
export const parseProgramListDto = (value: unknown, requireStatus = false) => asArray(value, "response").map((item, index) => parseProgramDto(item, `response[${index}]`, requireStatus));

const parseStageReferenceDto = (value: unknown, path: string): StageReferenceDto => { const item = asRecord(value, path); return { id: asId(item.id, `${path}.id`), trackId: asId(item.trackId, `${path}.trackId`), trackName: asString(item.trackName, `${path}.trackName`), courseId: asId(item.courseId, `${path}.courseId`), courseName: asString(item.courseName, `${path}.courseName`) }; };
export const parseLearningProgressDto = (value: unknown): LearningProgressDto => { const item = asRecord(value); return { studentId: asId(item.studentId, "response.studentId"), currentStage: item.currentStage === null ? null : parseStageReferenceDto(item.currentStage, "response.currentStage"), recommendedStage: item.recommendedStage === null ? null : parseStageReferenceDto(item.recommendedStage, "response.recommendedStage"), latestAttemptId: nullableId(item.latestAttemptId, "response.latestAttemptId"), version: asNonNegativeInteger(item.version, "response.version"), programs: asArray(item.programs, "response.programs").map((program, index) => parseProgramDto(program, `response.programs[${index}]`, true)) }; };
