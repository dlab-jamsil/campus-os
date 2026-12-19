import { isApiError } from "../../../shared/api/api-error";
import { parseAttendanceInputSource } from "../input-source";
import type { AttendanceRow } from "../../models";
import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import {
  asArray,
  asEnum,
  asId,
  asIsoTime,
  asNullableIsoInstant,
  asRecord,
  asString,
  asNullableString,
  asNonNegativeInteger,
} from "../../../shared/api/wire-contract";
import { GUARDIAN_FALLBACK_LABEL, guardianDisplayName, guardianRelationshipDisplay } from "../../guardian/guardian-display";
import { mapTodayAttendancePage } from "./today-attendance-mapper";
import { attendanceStatusDtoValues, parseTodayAttendancePageDto, type AttendanceStatusDto } from "./today-attendance-dto";

export type AttendanceRequester = {
  request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>>;
};

export type AttendanceStatus = AttendanceRow["status"];

export type AttendanceQuery = {
  date: string;
  signal?: AbortSignal;
};

// BE #392: pass the observed token unchanged, including 0 for an absent row.
export type AttendanceTarget = { enrollmentId: string; sessionId: string; expectedVersion: number };
export const isAttendanceConflict = (cause: unknown) => isApiError(cause) && cause.status === 409;
export type AttendanceMutation = AttendanceTarget & { status: AttendanceStatus };
export type AttendanceBatchResult = { changedCount: number; unchangedCount: number };
export const attendanceSaveFailureMessage = (cause: unknown) => {
  if (isApiError(cause) && cause.status === 409) return "출결 정보가 바뀌었습니다. 현재 명단을 확인한 뒤 다시 선택해 주세요.";
  if (isApiError(cause) && cause.status && cause.status >= 400 && cause.status < 500) return "일괄 저장이 거부되었습니다. 선택은 유지했습니다. 명단과 변경 권한을 확인해 주세요.";
  return "저장 결과를 확인하지 못했습니다. 선택은 유지했습니다. 다시 저장하기 전에 최신 명단을 확인해 주세요.";
};
export type KioskGuardianMatch = { guardianSelectionToken: string; guardianName: string | null; relationship: string | null };
export type KioskCandidate = { candidateToken: string; studentKey: string; studentName: string; action: "CHECK_IN" | "CHECK_OUT" | "DONE"; maskedStudentName: string; grade: string; courseName: string; scheduledAt: string };

export type TodayAttendanceResult = {
  rows: AttendanceRow[];
  summary: {
    totalCount: number;
    checkedCount: number;
    lateCount: number;
    notArrivedCount: number;
    absentCount: number;
    smsAttentionCount: number;
  };
};

const PAGE_SIZE = 100;

const statusToWire: Record<AttendanceStatus, AttendanceStatusDto> = {
  "미도착": "NOT_ARRIVED",
  "출석": "PRESENT",
  "지각": "LATE",
  "결석": "ABSENT",
};

const toDisplayTime = (value: string | null) => {
  if (!value) return "-";
  return new Intl.DateTimeFormat("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Seoul",
  }).format(new Date(value));
};

const toAttendanceRow = (item: ReturnType<typeof mapTodayAttendancePage>["items"][number]): AttendanceRow => ({
  version: item.version,
  inputSource: item.inputSource,
  id: item.id ?? `not-arrived-${item.mutationKey.enrollmentId}-${item.mutationKey.sessionId}`,
  enrollmentId: item.mutationKey.enrollmentId,
  sessionId: item.mutationKey.sessionId,
  studentId: item.student.id,
  courseId: item.course.id,
  instructorId: item.instructor?.id,
  student: item.student.name,
  grade: item.student.grade,
  course: item.course.name,
  teacher: item.instructor?.name ?? "미배정",
  scheduledAt: item.scheduledAt.slice(0, 5),
  checkedOutAt: item.checkedOutAt ? toDisplayTime(item.checkedOutAt) : undefined,
  canCheckout: item.canCheckout,
  attendanceNotice: item.attendanceNotice,
  departureNotice: item.departureNotice,
  checkedAt: toDisplayTime(item.checkedAt),
  status: item.statusLabel as AttendanceRow["status"],
  guardian: item.guardian.relationship || item.guardian.name || item.guardian.maskedPhone
    ? [guardianDisplayName({ name: item.guardian.name, relationship: item.guardian.relationship }), item.guardian.maskedPhone].filter(Boolean).join(" · ")
    : "보호자 미연결",
  guardianRole: item.guardian.relationship || item.guardian.name || item.guardian.maskedPhone
    ? guardianRelationshipDisplay(item.guardian.relationship) ?? GUARDIAN_FALLBACK_LABEL
    : undefined,
  guardianPhone: item.guardian.maskedPhone ?? undefined,
  smsStatus: item.smsStatusLabel as AttendanceRow["smsStatus"],
  contactTask: item.contactTask,
});

const buildTodayPath = (date: string, page: number) => {
  const params = new URLSearchParams({
    date,
    page: String(page),
    size: String(PAGE_SIZE),
    sort: "scheduledAt,asc",
  });
  return `/v1/attendance/today?${params.toString()}`;
};

const requestPage = async (
  requester: AttendanceRequester,
  date: string,
  page: number,
  signal?: AbortSignal,
) => {
  const response = await requester.request(buildTodayPath(date, page), { signal });
  return mapTodayAttendancePage(parseTodayAttendancePageDto(response.data));
};

export const getTodayAttendance = async (
  requester: AttendanceRequester,
  query: AttendanceQuery,
): Promise<TodayAttendanceResult> => {
  const first = await requestPage(requester, query.date, 0, query.signal);
  const remaining = [];
  for (let page = 1; page < first.pagination.totalPages; page += 1) {
    remaining.push(await requestPage(requester, query.date, page, query.signal));
  }
  return {
    rows: [first, ...remaining].flatMap((page) => page.items.map(toAttendanceRow)),
    summary: first.summary,
  };
};

const parseMutationResult = (value: unknown) => {
  const record = asRecord(value);
  return {
    version: asNonNegativeInteger(record.version, "response.version"),
    id: String(asId(record.id, "response.id")),
    enrollmentId: String(asId(record.enrollmentId, "response.enrollmentId")),
    sessionId: String(asId(record.classSessionId, "response.classSessionId")),
    status: asEnum(record.status, attendanceStatusDtoValues, "response.status"),
    checkedAt: asNullableIsoInstant(record.checkedAt, "response.checkedAt"),
    inputSource: parseAttendanceInputSource(record.inputSource),
    modifiedByName: asString(record.modifiedByName, "response.modifiedByName"),
  };
};

export const checkoutAttendance = async (requester: AttendanceRequester, row: AttendanceRow) => {
  if (!row.enrollmentId || !row.sessionId || !row.canCheckout) throw new Error("하원할 학생의 출결을 확인해 주세요.");
  await requester.request(
    `/v1/attendance/enrollments/${encodeURIComponent(row.enrollmentId)}/sessions/${encodeURIComponent(row.sessionId)}/checkout`,
    { method: "PUT", body: { version: asNonNegativeInteger(row.version, "request.version") } },
  );
};

export const changeAttendance = async (
  requester: AttendanceRequester,
  input: AttendanceMutation,
) => {
  const response = await requester.request(
    `/v1/attendance/enrollments/${encodeURIComponent(input.enrollmentId)}/sessions/${encodeURIComponent(input.sessionId)}`,
    { method: "PUT", body: { status: statusToWire[input.status], expectedVersion: asNonNegativeInteger(input.expectedVersion, "request.expectedVersion") } },
  );
  return parseMutationResult(response.data);
};

export type AttendanceBatchMutation = {
  items: AttendanceTarget[];
  status: AttendanceStatus;
};

export const changeAttendanceBatch = async (
  requester: AttendanceRequester,
  input: AttendanceBatchMutation,
) => {
  const response = await requester.request("/v1/attendance/batch", {
    method: "PUT",
    body: {
      status: statusToWire[input.status],
      items: input.items.map((item) => ({ enrollmentId: Number(item.enrollmentId), sessionId: Number(item.sessionId), expectedVersion: asNonNegativeInteger(item.expectedVersion, "request.items.expectedVersion") })),
    },
  });
  const record = asRecord(response.data, "response");
  return {
    items: asArray(record.items, "response.items").map((item) => parseMutationResult(item)),
    changedCount: asNonNegativeInteger(record.changedCount, "response.changedCount"),
    unchangedCount: asNonNegativeInteger(record.unchangedCount, "response.unchangedCount"),
  };
};

const parseToken = (value: unknown, path: string) => {
  const token = asString(value, path);
  if (!/^[0-9a-f-]{36}$/i.test(token)) throw new Error(`${path}: expected UUID`);
  return token;
};

export const lookupKioskGuardians = async (
  requester: AttendanceRequester,
  phoneLastFour: string,
): Promise<KioskGuardianMatch[]> => {
  const response = await requester.request("/v1/attendance/kiosk/lookup?includeCheckout=true", {
    method: "POST",
    body: { phoneLastFour },
  });
  const record = asRecord(response.data, "response");
  return asArray(record.guardians, "response.guardians").map((value, index) => {
    const item = asRecord(value, `response.guardians[${index}]`);
    return {
      guardianSelectionToken: parseToken(
        item.guardianSelectionToken,
        `response.guardians[${index}].guardianSelectionToken`,
      ),
      guardianName: asNullableString(item.guardianName ?? null, `response.guardians[${index}].guardianName`),
      relationship: asNullableString(item.relationship ?? null, `response.guardians[${index}].relationship`),
    };
  });
};

export const resolveKioskGuardian = async (
  requester: AttendanceRequester,
  token: string,
): Promise<KioskCandidate[]> => {
  const response = await requester.request(
    `/v1/attendance/kiosk/guardians/${encodeURIComponent(token)}/candidates?includeCheckout=true`,
    { method: "POST" },
  );
  return asArray(response.data, "response").map((value, index) => {
    const item = asRecord(value, `response[${index}]`);
    return {
      candidateToken: parseToken(item.candidateToken, `response[${index}].candidateToken`),
      studentKey: parseToken(item.studentKey, `response[${index}].studentKey`),
      studentName: asString(item.studentName, `response[${index}].studentName`),
      action: asEnum(item.action, ["CHECK_IN", "CHECK_OUT", "DONE"] as const, `response[${index}].action`),
      maskedStudentName: asString(item.maskedStudentName, `response[${index}].maskedStudentName`),
      grade: asNullableString(item.grade, `response[${index}].grade`) ?? "학년 미등록",
      courseName: asString(item.courseName, `response[${index}].courseName`),
      scheduledAt: asIsoTime(item.scheduledAt, `response[${index}].scheduledAt`).slice(0, 5),
    };
  });
};
export const recordKioskVisit = async (requester: AttendanceRequester, candidate: KioskCandidate) => {
  if (candidate.action === "DONE") throw new Error("이미 하원했어요.");
  const action = candidate.action === "CHECK_OUT" ? "check-out" : "check-in";
  const response = await requester.request(
    `/v1/attendance/kiosk/candidates/${encodeURIComponent(candidate.candidateToken)}/${action}`,
    { method: "POST" },
  );
  return parseMutationResult(response.data);
};
