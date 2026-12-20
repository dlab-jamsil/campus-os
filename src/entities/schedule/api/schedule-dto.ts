import {
  asArray,
  asBoolean,
  asEnum,
  asId,
  asIsoDate,
  asIsoTime,
  asNullableId,
  asNonNegativeInteger,
  asNullableString,
  asRecord,
  asString,
  parsePageFields,
  type IsoDate,
  type IsoTime,
  type PageDto,
} from "../../../shared/api/wire-contract";

export const sessionTypeDtoValues = ["REGULAR", "MAKEUP"] as const;
export const sessionStatusDtoValues = ["SCHEDULED", "CANCELLED", "COMPLETED"] as const;

export type SessionTypeDto = (typeof sessionTypeDtoValues)[number];
export type SessionStatusDto = (typeof sessionStatusDtoValues)[number];

export type ScheduleRosterItemDto = {
  studentId: number;
  studentName: string;
  temporary?: boolean;
  sessionOnly?: boolean;
  grade: string;
};

export type ScheduleItemDto = {
  sessionId: number;
  version?: number;
  classSlot?: RegularClassSlot;
  classId: number;
  className: string;
  courseId: number;
  courseName: string;
  instructorId: number | null;
  instructorName: string | null;
  date: IsoDate;
  startsAt: IsoTime;
  endsAt: IsoTime;
  room: string | null;
  sessionType: SessionTypeDto;
  status: SessionStatusDto;
  roster: ScheduleRosterItemDto[];
};

export type SchedulePageDto = PageDto<ScheduleItemDto>;

export type AcademicClassDto = {
  id: number;
  semesterId: number;
  courseId: number;
  curriculumNodeId?: string;
  learningStageId: number | null;
  name: string;
  instructorId: number | null;
  dayOfWeek: "MONDAY" | "TUESDAY" | "WEDNESDAY" | "THURSDAY" | "FRIDAY" | "SATURDAY" | "SUNDAY";
  startTime: IsoTime;
  room: string | null;
  version: number;
};

export type AcademicSemesterDto = {
  id: number;
  name: string;
  startDate: IsoDate;
  weekCount: number;
  excludedDates: IsoDate[];
  calendarEvents?: SemesterCalendarEvent[];
  memo: string | null;
  version: number;
};

export type SemesterCalendarEvent = { date: string; kind: "CONTEST" | "CERTIFICATION"; title: string };

const dayOfWeekValues = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const;

export const parseAcademicClassDto = (value: unknown, path = "response"): AcademicClassDto => {
  const record = asRecord(value, path);
  return {
    id: asId(record.id, `${path}.id`), semesterId: asId(record.semesterId, `${path}.semesterId`),
    courseId: asId(record.courseId, `${path}.courseId`),
    ...(record.curriculumNodeId == null ? {} : { curriculumNodeId: asString(record.curriculumNodeId, `${path}.curriculumNodeId`) }),
    learningStageId: record.learningStageId === undefined ? null : asNullableId(record.learningStageId, `${path}.learningStageId`),
    name: asString(record.name, `${path}.name`),
    instructorId: asNullableId(record.instructorId, `${path}.instructorId`),
    dayOfWeek: asEnum(record.dayOfWeek, dayOfWeekValues, `${path}.dayOfWeek`),
    startTime: asIsoTime(record.startTime, `${path}.startTime`), room: asNullableString(record.room, `${path}.room`),
    version: asNonNegativeInteger(record.version, `${path}.version`),
  };
};

export const parseAcademicClassListDto = (value: unknown): AcademicClassDto[] =>
  asArray(value, "response").map((item, index) => parseAcademicClassDto(item, `response[${index}]`));

export const parseScheduleCopyResultDto = (value: unknown) => {
  const record = asRecord(value);
  return {
    semester: parseAcademicSemesterDto(record.semester),
    copiedClassCount: asNonNegativeInteger(record.copiedClassCount, "response.copiedClassCount"),
    copiedEnrollmentCount: asNonNegativeInteger(record.copiedEnrollmentCount, "response.copiedEnrollmentCount"),
    copiedStudentCount: asNonNegativeInteger(record.copiedStudentCount, "response.copiedStudentCount"),
    excludedWithdrawnStudentCount: asNonNegativeInteger(record.excludedWithdrawnStudentCount, "response.excludedWithdrawnStudentCount"),
  };
};

export const parseAcademicSemesterDto = (value: unknown): AcademicSemesterDto => {
  const record = asRecord(value);
  return {
    id: asId(record.id, "response.id"), name: asString(record.name, "response.name"),
    startDate: asIsoDate(record.startDate, "response.startDate"),
    weekCount: asId(record.weekCount, "response.weekCount"),
    excludedDates: asArray(record.excludedDates, "response.excludedDates").map((date, index) => asIsoDate(date, `response.excludedDates[${index}]`)),
    calendarEvents: record.calendarEvents === undefined ? undefined : asArray(record.calendarEvents, "response.calendarEvents").map((item, index) => {
      const path = `response.calendarEvents[${index}]`;
      const event = asRecord(item, path);
      return { date: asIsoDate(event.date, path + ".date"), kind: asEnum(event.kind, ["CONTEST", "CERTIFICATION"] as const, path + ".kind"), title: asString(event.title, path + ".title") };
    }),
    memo: asNullableString(record.memo, "response.memo"),
    version: asNonNegativeInteger(record.version, "response.version"),
  };
};

export const parseAcademicSemesterListDto = (value: unknown): AcademicSemesterDto[] =>
  asArray(value, "response").map((item) => parseAcademicSemesterDto(item));

const parseRosterItem = (value: unknown, path: string): ScheduleRosterItemDto => {
  const record = asRecord(value, path);
  return {
    studentId: asId(record.studentId, `${path}.studentId`),
    studentName: asString(record.studentName, `${path}.studentName`),
    grade: asNullableString(record.grade, `${path}.grade`) ?? "학년 미등록",
    ...(record.temporary === undefined ? {} : { temporary: asBoolean(record.temporary, path + ".temporary") }),
    ...(record.sessionOnly === undefined ? {} : { sessionOnly: asBoolean(record.sessionOnly, path + ".sessionOnly") }),
  };
};

export type RegularClassSlot = Pick<AcademicClassDto, "dayOfWeek" | "room" | "version"> & { startsAt: IsoTime; endsAt: IsoTime };

const parseClassSlot = (value: unknown, path: string): RegularClassSlot => {
  const record = asRecord(value, path);
  return {
    dayOfWeek: asEnum(record.dayOfWeek, dayOfWeekValues, path + ".dayOfWeek"),
    startsAt: asIsoTime(record.startsAt, path + ".startsAt"),
    endsAt: asIsoTime(record.endsAt, path + ".endsAt"),
    room: asNullableString(record.room, path + ".room"),
    version: asNonNegativeInteger(record.version, path + ".version"),
  };
};

const parseScheduleItem = (value: unknown, path: string): ScheduleItemDto => {
  const record = asRecord(value, path);
  return {
    version: record.version === undefined ? undefined : asNonNegativeInteger(record.version, path + ".version"),
    classSlot: record.classSlot === undefined ? undefined : parseClassSlot(record.classSlot, path + ".classSlot"),
    sessionId: asId(record.sessionId, `${path}.sessionId`),
    classId: asId(record.classId, `${path}.classId`),
    className: asString(record.className, `${path}.className`),
    courseId: asId(record.courseId, `${path}.courseId`),
    courseName: asString(record.courseName, `${path}.courseName`),
    instructorId: asNullableId(record.instructorId, `${path}.instructorId`),
    instructorName: asNullableString(record.instructorName, `${path}.instructorName`),
    date: asIsoDate(record.date, `${path}.date`),
    startsAt: asIsoTime(record.startsAt, `${path}.startsAt`),
    endsAt: asIsoTime(record.endsAt, `${path}.endsAt`),
    room: asNullableString(record.room, `${path}.room`),
    sessionType: asEnum(record.sessionType, sessionTypeDtoValues, `${path}.sessionType`),
    status: asEnum(record.status, sessionStatusDtoValues, `${path}.status`),
    roster: asArray(record.roster, `${path}.roster`).map((item, index) =>
      parseRosterItem(item, `${path}.roster[${index}]`)),
  };
};

export const parseSchedulePageDto = (value: unknown): SchedulePageDto => {
  const record = asRecord(value);
  return {
    items: asArray(record.items, "response.items").map((item, index) =>
      parseScheduleItem(item, `response.items[${index}]`)),
    ...parsePageFields(record, "response"),
  };
};

export type ClassSessionDto = { id: number; date: IsoDate; status: SessionStatusDto };

/** GET /v1/academic/classes/{id}/sessions: every session of one class, including past and cancelled ones. */
export const parseClassSessionListDto = (value: unknown): ClassSessionDto[] =>
  asArray(value, "response").map((item, index) => {
    const path = `response[${index}]`;
    const record = asRecord(item, path);
    return {
      id: asId(record.id, `${path}.id`),
      date: asIsoDate(record.date, `${path}.date`),
      status: asEnum(record.status, sessionStatusDtoValues, `${path}.status`),
    };
  });
