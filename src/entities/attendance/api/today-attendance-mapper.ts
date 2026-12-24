import type { AttendanceInputSource } from "../input-source";
import type { ContactTask } from "../../contact-task/contact-task";
import type { IsoDate, IsoInstant, IsoTime } from "../../../shared/api/wire-contract";
import type {
  AttendanceSmsStatusDto,
  AttendanceStatusDto,
  GuardianRelationshipDto,
  TodayAttendanceItemDto,
  TodayAttendancePageDto,
} from "./today-attendance-dto";

export type AttendanceStatus = "not-arrived" | "present" | "late" | "absent";
export type AttendanceSmsStatus = "not-sent" | "pending" | "sent" | "failed";
export type GuardianRelationship = "mother" | "father" | "grandmother" | "grandfather" | "sibling" | "other";

export type TodayAttendance = {
  version: number;
  id: string | null;
  mutationKey: { enrollmentId: string; sessionId: string };
  student: { id: string; name: string; grade: string };
  course: { id: string; name: string };
  instructor: { id: string; name: string } | null;
  scheduledAt: IsoTime;
  checkedOutAt: TodayAttendanceItemDto["checkedOutAt"];
  canCheckout: TodayAttendanceItemDto["canCheckout"];
  attendanceNotice: TodayAttendanceItemDto["attendanceNotice"];
  departureNotice: TodayAttendanceItemDto["departureNotice"];
  checkedAt: IsoInstant | null;
  inputSource: AttendanceInputSource;
  status: AttendanceStatus;
  statusLabel: string;
  guardian: {
    relationship: GuardianRelationship | null;
    relationshipLabel: string | null;
    name: string | null;
    maskedPhone: string | null;
  };
  smsStatus: AttendanceSmsStatus;
  smsStatusLabel: string;
  contactTask: ContactTask | null;
  plannedAbsence: TodayAttendanceItemDto["plannedAbsence"];
};

export type TodayAttendancePage = {
  date: IsoDate;
  items: TodayAttendance[];
  summary: TodayAttendancePageDto["summary"];
  pagination: {
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
  };
};

const attendanceStatusMap: Record<AttendanceStatusDto, { value: AttendanceStatus; label: string }> = {
  NOT_ARRIVED: { value: "not-arrived", label: "미도착" },
  PRESENT: { value: "present", label: "출석" },
  LATE: { value: "late", label: "지각" },
  ABSENT: { value: "absent", label: "결석" },
};

const smsStatusMap: Record<AttendanceSmsStatusDto, { value: AttendanceSmsStatus; label: string }> = {
  NOT_SENT: { value: "not-sent", label: "발송 안 함" },
  PENDING: { value: "pending", label: "대기" },
  SENT: { value: "sent", label: "발송 완료" },
  FAILED: { value: "failed", label: "발송 실패" },
};

const guardianRelationshipMap: Record<GuardianRelationshipDto, { value: GuardianRelationship; label: string }> = {
  MOTHER: { value: "mother", label: "모" },
  FATHER: { value: "father", label: "부" },
  GRANDMOTHER: { value: "grandmother", label: "조모" },
  GRANDFATHER: { value: "grandfather", label: "조부" },
  SIBLING: { value: "sibling", label: "형제자매" },
  OTHER: { value: "other", label: "기타" },
};

const mapAttendanceItem = (dto: TodayAttendanceItemDto): TodayAttendance => ({
  version: dto.version,
  inputSource: dto.inputSource,
  id: dto.attendanceId === null ? null : String(dto.attendanceId),
  mutationKey: {
    enrollmentId: String(dto.enrollmentId),
    sessionId: String(dto.sessionId),
  },
  student: { id: String(dto.studentId), name: dto.studentName, grade: dto.grade },
  course: { id: String(dto.courseId), name: dto.courseName },
  instructor: dto.instructorId === null
    ? null
    : { id: String(dto.instructorId), name: dto.instructorName ?? "미배정" },
  scheduledAt: dto.scheduledAt,
  checkedOutAt: dto.checkedOutAt,
  canCheckout: dto.canCheckout,
  attendanceNotice: dto.attendanceNotice,
  departureNotice: dto.departureNotice,
  checkedAt: dto.checkedAt,
  status: attendanceStatusMap[dto.status].value,
  statusLabel: attendanceStatusMap[dto.status].label,
  guardian: {
    relationship: dto.guardianRelationship === null
      ? null
      : guardianRelationshipMap[dto.guardianRelationship].value,
    relationshipLabel: dto.guardianRelationship === null
      ? null
      : guardianRelationshipMap[dto.guardianRelationship].label,
    name: dto.guardianName,
    maskedPhone: dto.guardianPhone,
  },
  smsStatus: smsStatusMap[dto.smsStatus].value,
  smsStatusLabel: smsStatusMap[dto.smsStatus].label,
  contactTask: dto.contactTask,
  plannedAbsence: dto.plannedAbsence,
});

export const mapTodayAttendancePage = (dto: TodayAttendancePageDto): TodayAttendancePage => ({
  date: dto.date,
  items: dto.items.map(mapAttendanceItem),
  summary: dto.summary,
  pagination: {
    page: dto.page,
    size: dto.size,
    totalElements: dto.totalElements,
    totalPages: dto.totalPages,
  },
});
