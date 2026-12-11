import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { parseCourseDto, parseCourseListDto, parseLearningProgressDto, parseProgramDto, parseProgramListDto, parseStageDto, parseStageListDto, parseTrackDto, parseTrackListDto } from "./course-roadmap-dto";
import { categoryWire, mapCourse, mapLearningProgress, mapProgram, mapStage, mapTrack, statusWire, toneWire } from "./course-roadmap-mapper";
import type { CourseDefinition, LearningProgram, RoadmapGroup } from "../../models";

export type CourseRequester = { request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> };
const id = (value: string, label: string) => { const parsed = Number(value); if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new Error(`${label} 식별자가 올바르지 않습니다.`); return parsed; };
export type CourseInput = Omit<CourseDefinition, "id" | "version" | "code"> & { id?: string; version?: number };
export type ProgramInput = Pick<LearningProgram, "name" | "description" | "order"> & { id?: string; version?: number };
export type TrackInput = Pick<RoadmapGroup, "label" | "description" | "tone" | "nextGroupIds"> & { id?: string; version?: number; order: number; programId: string };
export type StageInput = { id?: string; courseId: string; detail: string; sequence: number; version?: number };

const courseBody = (input: CourseInput) => ({ name: input.name.trim(), category: categoryWire[input.category], target: input.target.trim(), description: input.description.trim(), durationMinutes: input.durationMinutes, status: statusWire[input.status] });
export const getCourses = async (requester: CourseRequester, includeInactive: boolean, signal?: AbortSignal) => parseCourseListDto((await requester.request(`/v1/academic/courses?includeInactive=${includeInactive}`, { signal })).data).map(mapCourse);
export const saveCourse = async (requester: CourseRequester, input: CourseInput) => mapCourse(parseCourseDto((await requester.request(input.id ? `/v1/academic/courses/${id(input.id, "수업")}` : "/v1/academic/courses", { method: input.id ? "PUT" : "POST", body: input.id ? { ...courseBody(input), version: input.version } : courseBody(input) })).data));
export const deactivateCourse = async (requester: CourseRequester, course: Pick<CourseDefinition, "id" | "version">) => { await requester.request(`/v1/academic/courses/${id(course.id, "수업")}`, { method: "DELETE", body: { version: course.version } }); };

export const getPrograms = async (requester: CourseRequester, signal?: AbortSignal) => parseProgramListDto((await requester.request("/v1/learning-paths/programs", { signal })).data).map(mapProgram);
const programBody = (input: ProgramInput) => ({ name: input.name.trim(), description: input.description.trim(), order: input.order });
export const saveProgram = async (requester: CourseRequester, input: ProgramInput) => mapProgram(parseProgramDto((await requester.request(input.id ? `/v1/learning-paths/programs/${id(input.id, "과정")}` : "/v1/learning-paths/programs", { method: input.id ? "PUT" : "POST", body: input.id ? { ...programBody(input), version: input.version } : programBody(input) })).data));
export const deleteProgram = async (requester: CourseRequester, program: Pick<LearningProgram, "id" | "version">) => { await requester.request(`/v1/learning-paths/programs/${id(program.id, "과정")}`, { method: "DELETE", body: { version: program.version } }); };
export const reorderPrograms = async (requester: CourseRequester, programs: Pick<LearningProgram, "id" | "version">[]) => parseProgramListDto((await requester.request("/v1/learning-paths/programs/order", { method: "PUT", body: { items: programs.map((program) => ({ id: id(program.id, "과정"), version: program.version })) } })).data).map(mapProgram);

export const getRoadmap = async (requester: CourseRequester, signal?: AbortSignal) => getPrograms(requester, signal).then((programs) => programs.flatMap((program) => program.tracks));
const trackBody = (input: TrackInput) => ({ name: input.label.trim(), description: input.description.trim(), order: input.order, style: toneWire[input.tone], nextTrackIds: input.nextGroupIds.map((next) => id(next, "다음 트랙")) });
export const saveTrack = async (requester: CourseRequester, input: TrackInput) => mapTrack(parseTrackDto((await requester.request(input.id ? `/v1/learning-paths/programs/${id(input.programId, "과정")}/tracks/${id(input.id, "트랙")}` : `/v1/learning-paths/programs/${id(input.programId, "과정")}/tracks`, { method: input.id ? "PUT" : "POST", body: input.id ? { ...trackBody(input), version: input.version } : trackBody(input) })).data));
export const deleteTrack = async (requester: CourseRequester, programId: string, track: Pick<RoadmapGroup, "id" | "version">) => { await requester.request(`/v1/learning-paths/programs/${id(programId, "과정")}/tracks/${id(track.id, "트랙")}`, { method: "DELETE", body: { version: track.version } }); };
export const reorderTracks = async (requester: CourseRequester, programId: string, tracks: Pick<RoadmapGroup, "id" | "version">[]) => parseTrackListDto((await requester.request(`/v1/learning-paths/programs/${id(programId, "과정")}/tracks/order`, { method: "PUT", body: { items: tracks.map((track) => ({ id: id(track.id, "트랙"), version: track.version })) } })).data).map(mapTrack);
export const replaceNextTracks = async (requester: CourseRequester, track: Pick<RoadmapGroup, "id" | "version" | "nextGroupIds">) => mapTrack(parseTrackDto((await requester.request(`/v1/learning-paths/tracks/${id(track.id, "트랙")}/next-tracks`, { method: "PUT", body: { nextTrackIds: track.nextGroupIds.map((next) => id(next, "다음 트랙")), version: track.version } })).data));

export const saveStage = async (requester: CourseRequester, programId: string, trackId: string, input: StageInput) => {
  const path = `/v1/learning-paths/programs/${id(programId, "과정")}/tracks/${id(trackId, "트랙")}/stages${input.id ? `/${id(input.id, "단계")}` : ""}`;
  return mapStage(parseStageDto((await requester.request(path, { method: input.id ? "PUT" : "POST", body: { courseId: id(input.courseId, "수업"), description: input.detail.trim(), sequence: input.sequence, ...(input.id ? { version: input.version } : {}) } })).data));
};
export const deleteStage = async (requester: CourseRequester, programId: string, trackId: string, stage: { id: string; version: number }) => { await requester.request(`/v1/learning-paths/programs/${id(programId, "과정")}/tracks/${id(trackId, "트랙")}/stages/${id(stage.id, "단계")}`, { method: "DELETE", body: { version: stage.version } }); };
export const reorderStages = async (requester: CourseRequester, programId: string, trackId: string, stages: { id: string; version: number }[]) => parseStageListDto((await requester.request(`/v1/learning-paths/programs/${id(programId, "과정")}/tracks/${id(trackId, "트랙")}/stages/order`, { method: "PUT", body: { items: stages.map((stage) => ({ id: id(stage.id, "단계"), version: stage.version })) } })).data).map(mapStage);

export const getStudentProgress = async (requester: CourseRequester, studentId: string, signal?: AbortSignal) => mapLearningProgress(parseLearningProgressDto((await requester.request(`/v1/learning-paths/students/${id(studentId, "학생")}`, { signal })).data));
export const updateStudentProgress = async (requester: CourseRequester, input: { studentId: string; stageId: string; version: number }) => mapLearningProgress(parseLearningProgressDto((await requester.request(`/v1/learning-paths/students/${id(input.studentId, "학생")}/current-stage`, { method: "PUT", body: { stageId: id(input.stageId, "단계"), version: input.version } })).data));
