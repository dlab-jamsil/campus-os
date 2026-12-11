import type { CourseDto, CourseCategoryDto, CourseStatusDto, LearningProgressDto, ProgramDto, TrackDto, TrackStyleDto } from "./course-roadmap-dto";

export const categoryLabels: Record<CourseCategoryDto, string> = { BLOCK_CODING: "블록코딩", PYTHON: "Python", PROJECT_OTHER: "프로젝트/기타" };
export const categoryWire: Record<string, CourseCategoryDto> = { 블록코딩: "BLOCK_CODING", Python: "PYTHON", "프로젝트/기타": "PROJECT_OTHER" };
export const statusLabels: Record<CourseStatusDto, "운영 중" | "준비 중" | "사용 안 함"> = { ACTIVE: "운영 중", DRAFT: "준비 중", INACTIVE: "사용 안 함" };
export const statusWire: Record<string, CourseStatusDto> = { "운영 중": "ACTIVE", "준비 중": "DRAFT", "사용 안 함": "INACTIVE" };
export const toneWire: Record<string, TrackStyleDto> = { green: "GREEN", blue: "BLUE", violet: "VIOLET", amber: "AMBER", rose: "ROSE" };

export const mapCourse = (dto: CourseDto) => ({ id: String(dto.id), code: dto.code, name: dto.name, category: categoryLabels[dto.category], target: dto.target, description: dto.description, durationMinutes: dto.durationMinutes, status: statusLabels[dto.status], version: dto.version });
export const mapStage = (stage: TrackDto["stages"][number]) => ({ id: String(stage.id), courseId: String(stage.courseId), courseName: stage.courseName, detail: stage.description, sequence: stage.sequence, version: stage.version, ...(stage.status ? { status: stage.status } : {}) });
export const mapTrack = (dto: TrackDto) => ({ id: String(dto.id), label: dto.name, description: dto.description, tone: dto.style.toLowerCase(), order: dto.order, version: dto.version, nextGroupIds: dto.nextTracks.map((track) => String(track.id)), items: dto.stages.map(mapStage) });
export const mapProgram = (dto: ProgramDto) => ({ id: String(dto.id), name: dto.name, description: dto.description, order: dto.order, version: dto.version, tracks: dto.tracks.map(mapTrack) });
const mapStageReference = (stage: NonNullable<LearningProgressDto["currentStage"]>) => ({ ...stage, id: String(stage.id), trackId: String(stage.trackId), courseId: String(stage.courseId) });
export const mapLearningProgress = (dto: LearningProgressDto) => ({ studentId: String(dto.studentId), currentStage: dto.currentStage && mapStageReference(dto.currentStage), recommendedStage: dto.recommendedStage && mapStageReference(dto.recommendedStage), latestAttemptId: dto.latestAttemptId === null ? null : String(dto.latestAttemptId), version: dto.version, programs: dto.programs.map(mapProgram) });

export type LearningProgress = ReturnType<typeof mapLearningProgress>;
