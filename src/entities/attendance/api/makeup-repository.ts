import type { MakeupRow } from "../../models";
import type { AttendanceRequester } from "./attendance-repository";
import {
  asArray,
  asBoolean,
  asEnum,
  asId,
  asIsoDate,
  asNonNegativeInteger,
  asNullableId,
  asNullableIsoInstant,
  asNullableString,
  asRecord,
  asString,
  parsePageFields,
} from "../../../shared/api/wire-contract";

const makeupStatuses = ["REQUESTED", "SCHEDULED", "COMPLETED", "SKIPPED"] as const;
const noticeStatuses = ["NOT_SENT", "REQUESTED", "SENT", "FAILED", "NOT_APPLICABLE"] as const;

type MakeupStatus = (typeof makeupStatuses)[number];
type NoticeStatus = (typeof noticeStatuses)[number];

type MakeupDto = {
  originalInstructorId?: number;
  contactRequested?: boolean;
  id: number;
  attendanceId: number;
  enrollmentId: number;
  studentId: number;
  studentName: string;
  grade: string;
  courseName: string;
  absentDate: string;
  absenceReason: string | null;
  assignedAccountId: number | null;
  assignedAccountName: string | null;
  replacementCourseId: number | null;
  replacementCourseName: string | null;
  scheduledAt: string | null;
  status: MakeupStatus;
  noticeStatus: NoticeStatus;
  version: number;
};

const statusLabel: Record<MakeupStatus, MakeupRow["status"]> = {
  REQUESTED: "일정 필요",
  SCHEDULED: "예정",
  COMPLETED: "완료",
  SKIPPED: "보강 안 함",
};

const noticeLabel: Record<NoticeStatus, MakeupRow["notice"]> = {
  NOT_SENT: "안내 필요",
  REQUESTED: "안내 대기",
  SENT: "안내 완료",
  FAILED: "발송 실패",
  NOT_APPLICABLE: "해당 없음",
};

const parseMakeup = (value: unknown, path = "response"): MakeupDto => {
  const item = asRecord(value, path);
  return {
    id: asId(item.id, `${path}.id`),
    attendanceId: asId(item.attendanceId, `${path}.attendanceId`),
    enrollmentId: asId(item.enrollmentId, `${path}.enrollmentId`),
    studentId: asId(item.studentId, `${path}.studentId`),
    studentName: asString(item.studentName, `${path}.studentName`),
    grade: asNullableString(item.grade, `${path}.grade`) ?? "학년 미등록",
    courseName: asString(item.courseName, `${path}.courseName`),
    absentDate: asIsoDate(item.absentDate, `${path}.absentDate`),
    absenceReason: asNullableString(item.absenceReason, `${path}.absenceReason`),
    assignedAccountId: asNullableId(item.assignedAccountId, `${path}.assignedAccountId`),
    assignedAccountName: asNullableString(item.assignedAccountName, `${path}.assignedAccountName`),
    replacementCourseId: asNullableId(item.replacementCourseId, `${path}.replacementCourseId`),
    replacementCourseName: asNullableString(item.replacementCourseName, `${path}.replacementCourseName`),
    scheduledAt: asNullableIsoInstant(item.scheduledAt, `${path}.scheduledAt`),
    originalInstructorId: item.originalInstructorId == null ? undefined : asId(item.originalInstructorId, `${path}.originalInstructorId`),
    contactRequested: item.contactRequested == null ? undefined : asBoolean(item.contactRequested, `${path}.contactRequested`),
    status: asEnum(item.status, makeupStatuses, `${path}.status`),
    noticeStatus: asEnum(item.noticeStatus, noticeStatuses, `${path}.noticeStatus`),
    version: asNonNegativeInteger(item.version, `${path}.version`),
  };
};

const scheduleParts = (scheduledAt: string | null) => {
  if (!scheduledAt) return { scheduledDate: "-", scheduledTime: "-" };
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(scheduledAt));
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return { scheduledDate: `${value("year")}-${value("month")}-${value("day")}`, scheduledTime: `${value("hour")}:${value("minute")}` };
};

const mapMakeup = (item: MakeupDto): MakeupRow => ({
  id: String(item.id),
  ...(item.originalInstructorId && { originalInstructorId: String(item.originalInstructorId) }),
  ...(item.status === "REQUESTED" && item.contactRequested && { contactRequested: true }),
  attendanceId: String(item.attendanceId),
  enrollmentId: String(item.enrollmentId),
  studentId: String(item.studentId),
  assignedAccountId: item.assignedAccountId === null ? undefined : String(item.assignedAccountId),
  courseId: item.replacementCourseId === null ? undefined : String(item.replacementCourseId),
  student: item.studentName,
  grade: item.grade,
  course: item.courseName,
  absentDate: item.absentDate,
  reason: item.absenceReason ?? "사유 미입력",
  teacher: item.assignedAccountName ?? "미배정",
  ...scheduleParts(item.scheduledAt),
  status: statusLabel[item.status],
  notice: noticeLabel[item.noticeStatus],
  version: item.version,
});

export type MakeupResult = {
  rows: MakeupRow[];
  summary: { requestedCount: number; scheduledCount: number; completedCount: number };
};

export const getMakeups = async (requester: AttendanceRequester): Promise<MakeupResult> => {
  const response = await requester.request("/v1/attendance/makeups?page=0&size=100");
  const page = asRecord(response.data);
  const pagination = parsePageFields(page, "response");
  const pages = [page];
  for (let index = 1; index < pagination.totalPages; index += 1) {
    const next = await requester.request(`/v1/attendance/makeups?page=${index}&size=100`);
    pages.push(asRecord(next.data));
  }
  const summary = asRecord(page.summary, "response.summary");
  return {
    rows: pages.flatMap((current, pageIndex) => asArray(current.items, `response[${pageIndex}].items`).map((item, itemIndex) => mapMakeup(parseMakeup(item, `response[${pageIndex}].items[${itemIndex}]`)))),
    summary: {
      requestedCount: asNonNegativeInteger(summary.requestedCount, "response.summary.requestedCount"),
      scheduledCount: asNonNegativeInteger(summary.scheduledCount, "response.summary.scheduledCount"),
      completedCount: asNonNegativeInteger(summary.completedCount, "response.summary.completedCount"),
    },
  };
};

const update = async (requester: AttendanceRequester, path: string, body: Record<string, unknown>) => {
  const response = await requester.request(path, { method: "PUT", body });
  return mapMakeup(parseMakeup(response.data));
};

export const scheduleMakeup = (requester: AttendanceRequester, row: MakeupRow) => {
  if (!row.assignedAccountId || !row.courseId || row.scheduledDate === "-" || row.scheduledTime === "-") throw new Error("보강 담당자, 과정과 일정을 확인해 주세요.");
  return update(requester, `/v1/attendance/makeups/${encodeURIComponent(row.id)}/schedule`, {
    assignedAccountId: Number(row.assignedAccountId),
    courseId: Number(row.courseId),
    scheduledDate: row.scheduledDate,
    scheduledTime: row.scheduledTime,
    version: row.version,
  });
};

export const skipMakeup = (requester: AttendanceRequester, row: MakeupRow) => update(requester, `/v1/attendance/makeups/${encodeURIComponent(row.id)}/skip`, { reason: "보강을 진행하지 않음", version: row.version });
export const completeMakeup = (requester: AttendanceRequester, row: MakeupRow) => update(requester, `/v1/attendance/makeups/${encodeURIComponent(row.id)}/complete`, { version: row.version });
export const requestMakeupNotice = (requester: AttendanceRequester, row: MakeupRow) => update(requester, `/v1/attendance/makeups/${encodeURIComponent(row.id)}/notice`, { version: row.version });
