import type { IsoDate, IsoTime } from "../../../shared/api/wire-contract";
import type { RegularClassSlot, ScheduleItemDto, SchedulePageDto, SessionStatusDto, SessionTypeDto } from "./schedule-dto";

export type ScheduleSessionType = "regular" | "makeup";
export type ScheduleSessionStatus = "scheduled" | "cancelled" | "completed";

export type ScheduleRosterStudent = {
  id: string;
  name: string;
  grade: string;
  temporary?: boolean;
  sessionOnly?: boolean;
};

export type ScheduleSession = {
  id: string;
  version?: number;
  classSlot?: RegularClassSlot;
  classId: string;
  className: string;
  courseId: string;
  courseName: string;
  instructor: { id: string; name: string } | null;
  date: IsoDate;
  startsAt: IsoTime;
  endsAt: IsoTime;
  room: string;
  type: ScheduleSessionType;
  typeLabel: string;
  status: ScheduleSessionStatus;
  statusLabel: string;
  roster: ScheduleRosterStudent[];
};

export type SchedulePage = {
  items: ScheduleSession[];
  pagination: {
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
  };
};

const sessionTypeMap: Record<SessionTypeDto, { value: ScheduleSessionType; label: string }> = {
  REGULAR: { value: "regular", label: "정규 수업" },
  MAKEUP: { value: "makeup", label: "보강" },
};

const sessionStatusMap: Record<SessionStatusDto, { value: ScheduleSessionStatus; label: string }> = {
  SCHEDULED: { value: "scheduled", label: "예정" },
  CANCELLED: { value: "cancelled", label: "휴강" },
  COMPLETED: { value: "completed", label: "완료" },
};

const mapScheduleItem = (dto: ScheduleItemDto): ScheduleSession => ({
  id: String(dto.sessionId),
  version: dto.version,
  classSlot: dto.classSlot,
  classId: String(dto.classId),
  className: dto.className,
  courseId: String(dto.courseId),
  courseName: dto.courseName,
  instructor: dto.instructorId === null
    ? null
    : { id: String(dto.instructorId), name: dto.instructorName ?? "미배정" },
  date: dto.date,
  startsAt: dto.startsAt,
  endsAt: dto.endsAt,
  room: dto.room ?? "",
  type: sessionTypeMap[dto.sessionType].value,
  typeLabel: sessionTypeMap[dto.sessionType].label,
  status: sessionStatusMap[dto.status].value,
  statusLabel: sessionStatusMap[dto.status].label,
  roster: dto.roster.map((student) => ({
    id: String(student.studentId),
    name: student.studentName,
    grade: student.grade,
    ...(student.temporary && { temporary: true }),
    ...(student.sessionOnly && { sessionOnly: true }),
  })),
});

export const mapSchedulePage = (dto: SchedulePageDto): SchedulePage => ({
  items: dto.items.map(mapScheduleItem),
  pagination: {
    page: dto.page,
    size: dto.size,
    totalElements: dto.totalElements,
    totalPages: dto.totalPages,
  },
});
