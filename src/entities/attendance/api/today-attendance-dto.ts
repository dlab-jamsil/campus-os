import { parseAttendanceInputSource, type AttendanceInputSource } from "../input-source";
import { parseOptionalContactTask, type ContactTask } from "../../contact-task/contact-task";
import type { AttendancePlannedAbsence } from "../planned-absence";
import { parseAttendancePlannedAbsence } from "./planned-absence-repository";
import {
  asArray,
  asEnum,
  asId,
  asIsoDate,
  asIsoTime,
  asNullableId,
  asNullableIsoInstant,
  asNullableString,
  asNonNegativeInteger,
  asRecord,
  asString,
  parsePageFields,
  type IsoDate,
  type IsoInstant,
  type IsoTime,
  type PageDto,
} from "../../../shared/api/wire-contract";

export const attendanceStatusDtoValues = ["NOT_ARRIVED", "PRESENT", "LATE", "ABSENT"] as const;
export const attendanceSmsStatusDtoValues = ["NOT_SENT", "PENDING", "SENT", "FAILED"] as const;
export const guardianRelationshipDtoValues = [
  "MOTHER",
  "FATHER",
  "GRANDMOTHER",
  "GRANDFATHER",
  "SIBLING",
  "OTHER",
] as const;

export type AttendanceStatusDto = (typeof attendanceStatusDtoValues)[number];
export type AttendanceSmsStatusDto = (typeof attendanceSmsStatusDtoValues)[number];
export type GuardianRelationshipDto = (typeof guardianRelationshipDtoValues)[number];

const parseNotice = (value: unknown, path: string) => {
  if (value == null) return null;
  const row = asRecord(value, path);
  const id = asNullableId(row.deliveryId ?? null, path + ".deliveryId");
  return {
    kind: asEnum(row.kind, ["ARRIVAL", "LATE", "ABSENCE", "DEPARTURE"] as const, path + ".kind"),
    status: asEnum(row.status, ["PENDING", "SENDING", "SENT", "FAILED", "SKIPPED", "UNKNOWN", "CANCELED"] as const, path + ".status"),
    deliveryId: id == null ? null : String(id),
  };
};

export type TodayAttendanceItemDto = {
  version: number;
  attendanceId: number | null;
  enrollmentId: number;
  sessionId: number;
  studentId: number;
  studentName: string;
  grade: string;
  courseId: number;
  courseName: string;
  instructorId: number | null;
  instructorName: string | null;
  scheduledAt: IsoTime;
  checkedOutAt: IsoInstant | null;
  canCheckout: boolean;
  attendanceNotice: ReturnType<typeof parseNotice>;
  departureNotice: ReturnType<typeof parseNotice>;
  checkedAt: IsoInstant | null;
  inputSource: AttendanceInputSource;
  status: AttendanceStatusDto;
  guardianRelationship: GuardianRelationshipDto | null;
  guardianName: string | null;
  guardianPhone: string | null;
  smsStatus: AttendanceSmsStatusDto;
  contactTask: ContactTask | null;
  plannedAbsence: AttendancePlannedAbsence | null;
};

export type TodayAttendanceSummaryDto = {
  totalCount: number;
  checkedCount: number;
  lateCount: number;
  notArrivedCount: number;
  absentCount: number;
  smsAttentionCount: number;
};

export type TodayAttendancePageDto = PageDto<TodayAttendanceItemDto> & {
  date: IsoDate;
  summary: TodayAttendanceSummaryDto;
};

const parseAttendanceItem = (value: unknown, path: string): TodayAttendanceItemDto => {
  const record = asRecord(value, path);
  return {
    version: asNonNegativeInteger(record.version, `${path}.version`),
    attendanceId: asNullableId(record.attendanceId, `${path}.attendanceId`),
    enrollmentId: asId(record.enrollmentId, `${path}.enrollmentId`),
    sessionId: asId(record.sessionId, `${path}.sessionId`),
    studentId: asId(record.studentId, `${path}.studentId`),
    studentName: asString(record.studentName, `${path}.studentName`),
    grade: asNullableString(record.grade, `${path}.grade`) ?? "학년 미등록",
    courseId: asId(record.courseId, `${path}.courseId`),
    courseName: asString(record.courseName, `${path}.courseName`),
    instructorId: asNullableId(record.instructorId, `${path}.instructorId`),
    instructorName: asNullableString(record.instructorName, `${path}.instructorName`),
    scheduledAt: asIsoTime(record.scheduledAt, `${path}.scheduledAt`),
    checkedOutAt: asNullableIsoInstant(record.checkedOutAt ?? null, path + ".checkedOutAt"),
    canCheckout: record.canCheckout === true,
    attendanceNotice: parseNotice(record.attendanceNotice, path + ".attendanceNotice"),
    departureNotice: parseNotice(record.departureNotice, path + ".departureNotice"),
    checkedAt: asNullableIsoInstant(record.checkedAt, `${path}.checkedAt`),
    inputSource: parseAttendanceInputSource(record.inputSource),
    status: asEnum(record.status, attendanceStatusDtoValues, `${path}.status`),
    guardianRelationship: record.guardianRelationship === null
      ? null
      : asEnum(record.guardianRelationship, guardianRelationshipDtoValues, `${path}.guardianRelationship`),
    guardianName: asNullableString(record.guardianName, `${path}.guardianName`),
    guardianPhone: asNullableString(record.guardianPhone, `${path}.guardianPhone`),
    smsStatus: asEnum(record.smsStatus, attendanceSmsStatusDtoValues, `${path}.smsStatus`),
    contactTask: parseOptionalContactTask(record.contactTask, `${path}.contactTask`),
    plannedAbsence: parseAttendancePlannedAbsence(record.plannedAbsence, `${path}.plannedAbsence`),
  };
};

const parseSummary = (value: unknown, path: string): TodayAttendanceSummaryDto => {
  const record = asRecord(value, path);
  return {
    totalCount: asNonNegativeInteger(record.totalCount, `${path}.totalCount`),
    checkedCount: asNonNegativeInteger(record.checkedCount, `${path}.checkedCount`),
    lateCount: asNonNegativeInteger(record.lateCount, `${path}.lateCount`),
    notArrivedCount: asNonNegativeInteger(record.notArrivedCount, `${path}.notArrivedCount`),
    absentCount: asNonNegativeInteger(record.absentCount, `${path}.absentCount`),
    smsAttentionCount: asNonNegativeInteger(record.smsAttentionCount, `${path}.smsAttentionCount`),
  };
};

export const parseTodayAttendancePageDto = (value: unknown): TodayAttendancePageDto => {
  const record = asRecord(value);
  return {
    date: asIsoDate(record.date, "response.date"),
    items: asArray(record.items, "response.items").map((item, index) =>
      parseAttendanceItem(item, `response.items[${index}]`)),
    summary: parseSummary(record.summary, "response.summary"),
    ...parsePageFields(record, "response"),
  };
};
