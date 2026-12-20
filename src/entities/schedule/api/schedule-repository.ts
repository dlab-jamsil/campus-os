import { scheduleRequestWindows } from "../semester-window";
import type { SemesterCalendarEvent } from "./schedule-dto";
import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { asNullableId, asRecord } from "../../../shared/api/wire-contract";
import { mapSchedulePage, type ScheduleSession } from "./schedule-mapper";
import { parseAcademicClassDto, parseAcademicClassListDto, parseAcademicSemesterDto, parseAcademicSemesterListDto, parseClassSessionListDto, parseScheduleCopyResultDto, parseSchedulePageDto } from "./schedule-dto";

export type ScheduleScope = "mine" | "campus";

export type ScheduleQuery = {
  from: string;
  to: string;
  scope: ScheduleScope;
  semesterId?: string;
  signal?: AbortSignal;
};

export type AuthenticatedRequester = {
  request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>>;
};

export type ScheduleResult = {
  sessions: ScheduleSession[];
  totalElements: number;
};

const PAGE_SIZE = 100;

const buildPath = ({ from, to, scope, semesterId }: ScheduleQuery, page: number) => {
  const params = new URLSearchParams({
    from,
    to,
    scope,
    page: String(page),
    size: String(PAGE_SIZE),
    sort: "date,asc",
  });
  if (semesterId) params.set("semesterId", String(numericId(semesterId, "학기")));
  return `/v1/academic/schedule?${params.toString()}`;
};

const requestPage = async (requester: AuthenticatedRequester, query: ScheduleQuery, page: number) => {
  query.signal?.throwIfAborted();
  const response = await requester.request(buildPath(query, page), { signal: query.signal });
  query.signal?.throwIfAborted();
  return mapSchedulePage(parseSchedulePageDto(response.data));
};

/** Loads every session in the selected 93-day window without losing later pages. */
export const getSchedule = async (
  requester: AuthenticatedRequester,
  query: ScheduleQuery,
): Promise<ScheduleResult> => {
  const first = await requestPage(requester, query, 0);
  const remaining = [];
  for (let page = 1; page < first.pagination.totalPages; page += 1) {
    remaining.push(await requestPage(requester, query, page));
  }

  return {
    sessions: [first, ...remaining].flatMap((page) => page.items),
    totalElements: first.pagination.totalElements,
  };
};

/** Loads a complete semester while preserving the bounded, paginated schedule contract. */
export const getScheduleRange = async (requester: AuthenticatedRequester, query: ScheduleQuery): Promise<ScheduleResult> => {
  const sessions = new Map<string, ScheduleSession>();
  for (const window of scheduleRequestWindows(query.from, query.to)) {
    query.signal?.throwIfAborted();
    const result = await getSchedule(requester, { ...query, ...window });
    query.signal?.throwIfAborted();
    result.sessions.forEach((session) => sessions.set(session.id, session));
  }
  return {
    sessions: [...sessions.values()].sort((a, b) => a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id)),
    totalElements: sessions.size,
  };
};

export type CreateScheduleClassInput = {
  semesterId: string; courseId: string; curriculumNodeId?: string; learningStageId?: string | null; name: string; instructorId: string | null;
  dayOfWeek: "MONDAY" | "TUESDAY" | "WEDNESDAY" | "THURSDAY" | "FRIDAY" | "SATURDAY" | "SUNDAY";
  startTime: string; room: string;
};

export type ScheduleClass = CreateScheduleClassInput & { id: string; version: number };
export type RoadmapClassAssignment = ScheduleClass & { semesterName: string; semesterStartDate: string };
export type UpdateScheduleClassInput = CreateScheduleClassInput & { id: string; version: number };

export type DuplicateScheduleInput = {
  sourceSemesterId: string;
  target: { name: string; startDate: string; excludedDates: string[]; memo: string };
};

export type AcademicSemester = {
  id: string;
  name: string;
  startDate: string;
  weekCount: number;
  excludedDates: string[];
  calendarEvents?: SemesterCalendarEvent[];
  memo: string;
  version: number;
};

export type UpdateSemesterInput = AcademicSemester;
export type CreateSemesterInput = Omit<AcademicSemester, "id" | "version" | "weekCount" | "calendarEvents">;

const numericId = (value: string, label: string) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error(`${label} 식별자가 올바르지 않습니다.`);
  return id;
};

const mapClass = (dto: ReturnType<typeof parseAcademicClassDto>): ScheduleClass => ({
  id: String(dto.id), semesterId: String(dto.semesterId), courseId: String(dto.courseId), name: dto.name,
  ...(dto.curriculumNodeId && { curriculumNodeId: dto.curriculumNodeId }),
  learningStageId: dto.learningStageId === null ? null : String(dto.learningStageId),
  instructorId: dto.instructorId === null ? null : String(dto.instructorId), dayOfWeek: dto.dayOfWeek,
  startTime: dto.startTime, room: dto.room ?? "", version: dto.version,
});

const mapSemester = (dto: ReturnType<typeof parseAcademicSemesterDto>): AcademicSemester => ({
  id: String(dto.id), name: dto.name, startDate: dto.startDate, weekCount: dto.weekCount,
  excludedDates: dto.excludedDates, calendarEvents: dto.calendarEvents, memo: dto.memo ?? "", version: dto.version,
});

export const getAcademicSemesters = async (requester: AuthenticatedRequester, signal?: AbortSignal) => {
  const response = await requester.request("/v1/academic/semesters", { signal });
  return parseAcademicSemesterListDto(response.data).map(mapSemester);
};

export const getAcademicClasses = async (requester: AuthenticatedRequester, semesterId: string, signal?: AbortSignal) => {
  const response = await requester.request(`/v1/academic/classes?semesterId=${numericId(semesterId, "학기")}`, { signal });
  return parseAcademicClassListDto(response.data).map(mapClass);
};

export const getDefaultSemesterId = async (requester: AuthenticatedRequester) => {
  const response = await requester.request("/v1/academic/default-semester");
  const record = asRecord(response.data);
  const id = asNullableId(record.semesterId, "response.semesterId");
  return id === null ? null : String(id);
};

export const updateDefaultSemesterId = async (requester: AuthenticatedRequester, semesterId: string) => {
  const response = await requester.request("/v1/academic/default-semester", {
    method: "PUT",
    body: { semesterId: numericId(semesterId, "학기") },
  });
  const record = asRecord(response.data);
  const id = asNullableId(record.semesterId, "response.semesterId");
  return id === null ? null : String(id);
};

export const createAcademicSemester = async (requester: AuthenticatedRequester, input: CreateSemesterInput) => {
  const response = await requester.request("/v1/academic/semesters", {
    method: "POST",
    body: { name: input.name.trim(), startDate: input.startDate, excludedDates: input.excludedDates, memo: input.memo.trim() || null },
  });
  return mapSemester(parseAcademicSemesterDto(response.data));
};

export const updateAcademicSemester = async (requester: AuthenticatedRequester, input: UpdateSemesterInput) => {
  const response = await requester.request(`/v1/academic/semesters/${numericId(input.id, "학기")}`, {
    method: "PUT",
    body: { name: input.name.trim(), startDate: input.startDate, excludedDates: input.excludedDates, calendarEvents: input.calendarEvents, memo: input.memo.trim() || null, version: input.version },
  });
  return mapSemester(parseAcademicSemesterDto(response.data));
};

const classBody = (input: CreateScheduleClassInput) => ({
  semesterId: numericId(input.semesterId, "학기"), courseId: numericId(input.courseId, "과정"),
  ...(input.curriculumNodeId !== undefined && { curriculumNodeId: input.curriculumNodeId }),
  learningStageId: input.learningStageId ? numericId(input.learningStageId, "수업 노드") : null,
  name: input.name.trim(), instructorId: input.instructorId ? numericId(input.instructorId, "강사") : null,
  dayOfWeek: input.dayOfWeek, startTime: input.startTime, room: input.room.trim() || null,
});

export const createScheduleClass = async (requester: AuthenticatedRequester, input: CreateScheduleClassInput) => {
  const response = await requester.request("/v1/academic/classes", {
    method: "POST",
    body: classBody(input),
  });
  return mapClass(parseAcademicClassDto(response.data));
};

export const getScheduleClass = async (requester: AuthenticatedRequester, classId: string) => {
  const response = await requester.request(`/v1/academic/classes/${numericId(classId, "수업")}`);
  return mapClass(parseAcademicClassDto(response.data));
};

export const updateScheduleClass = async (requester: AuthenticatedRequester, input: UpdateScheduleClassInput) => {
  const response = await requester.request(`/v1/academic/classes/${numericId(input.id, "수업")}`, {
    method: "PUT", body: { ...classBody(input), version: input.version },
  });
  return mapClass(parseAcademicClassDto(response.data));
};

export type UpdateTodaySessionInput = {
  classId: string; sessionId: string; date: string; version: number; classVersion: number;
  startsAt: string; endsAt: string; roomOverride: string | null;
};

export const updateTodaySession = async (requester: AuthenticatedRequester, { classId, sessionId, ...body }: UpdateTodaySessionInput) => {
  await requester.request(`/v1/academic/classes/${numericId(classId, "반")}/sessions/${numericId(sessionId, "회차")}`, { method: "PUT", body });
};

export const updateClassLearningStage = async (
  requester: AuthenticatedRequester,
  input: Pick<ScheduleClass, "id" | "version"> & { learningStageId: string | null },
) => {
  const response = await requester.request(`/v1/academic/classes/${numericId(input.id, "수업")}/learning-stage`, {
    method: "PUT",
    body: { learningStageId: input.learningStageId ? numericId(input.learningStageId, "수업 노드") : null, version: input.version },
  });
  return mapClass(parseAcademicClassDto(response.data));
};

export const deleteScheduleClass = async (
  requester: AuthenticatedRequester,
  input: Pick<ScheduleClass, "id" | "version">,
) => {
  await requester.request(`/v1/academic/classes/${numericId(input.id, "수업")}`, {
    method: "DELETE",
    body: { version: input.version },
  });
};

/** Remaining sessions that a class closure would cancel: scheduled sessions from today on. */
export const getClassRemainingSessionCount = async (requester: AuthenticatedRequester, classId: string, today: string) => {
  const response = await requester.request(`/v1/academic/classes/${numericId(classId, "수업")}/sessions`);
  return parseClassSessionListDto(response.data).filter((session) => session.status === "SCHEDULED" && session.date >= today).length;
};

export const duplicateSemesterSchedule = async (requester: AuthenticatedRequester, input: DuplicateScheduleInput) => {
  const sourceId = numericId(input.sourceSemesterId, "원본 학기");
  const response = await requester.request(`/v1/academic/semesters/${sourceId}/copies`, { method: "POST", body: {
    name: input.target.name.trim(), startDate: input.target.startDate,
    excludedDates: input.target.excludedDates, memo: input.target.memo.trim() || null,
  } });
  const result = parseScheduleCopyResultDto(response.data);
  return { ...result, semester: mapSemester(result.semester) };
};
