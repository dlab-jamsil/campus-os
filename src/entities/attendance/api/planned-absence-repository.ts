import { isApiError } from "../../../shared/api/api-error";
import { asArray, asEnum, asId, asIsoDate, asIsoTime, asNonNegativeInteger, asRecord, asString } from "../../../shared/api/wire-contract";
import { plannedAbsenceStatusValues, type AttendancePlannedAbsence, type PlannedAbsence, type PlannedAbsenceStatus } from "../planned-absence";
import type { AttendanceRequester } from "./attendance-repository";

const basePath = "/v1/attendance/planned-absences";

export const parseAttendancePlannedAbsence = (value: unknown, path: string): AttendancePlannedAbsence | null => {
  // BE #504 이전 응답에는 필드가 없다. ACTIVE 결석 예정이 없을 때도 null이다.
  if (value == null) return null;
  const record = asRecord(value, path);
  return {
    id: String(asId(record.id, `${path}.id`)),
    reason: asString(record.reason, `${path}.reason`),
    createdByName: asString(record.createdByName, `${path}.createdByName`),
    version: asNonNegativeInteger(record.version, `${path}.version`),
  };
};

const parsePlannedAbsence = (value: unknown, path: string): PlannedAbsence => {
  const record = asRecord(value, path);
  const session = asRecord(record.session, `${path}.session`);
  return {
    ...parseAttendancePlannedAbsence(record, path)!,
    enrollmentId: String(asId(record.enrollmentId, `${path}.enrollmentId`)),
    sessionId: String(asId(record.sessionId, `${path}.sessionId`)),
    studentId: String(asId(record.studentId, `${path}.studentId`)),
    studentName: asString(record.studentName, `${path}.studentName`),
    status: asEnum(record.status, plannedAbsenceStatusValues, `${path}.status`),
    session: {
      date: asIsoDate(session.date, `${path}.session.date`),
      startsAt: asIsoTime(session.startsAt, `${path}.session.startsAt`).slice(0, 5),
      courseName: asString(session.courseName, `${path}.session.courseName`),
    },
  };
};

export type PlannedAbsenceTarget = { enrollmentId: string; sessionId: string; reason: string };

/** 같은 수강·회차에 ACTIVE 결석 예정이 이미 있으면 서버가 기존 행을 200으로 돌려준다. 사유는 바뀌지 않는다. */
export const createPlannedAbsence = async (requester: AttendanceRequester, input: PlannedAbsenceTarget) => {
  const reason = input.reason.trim();
  const response = await requester.request(basePath, {
    method: "POST",
    body: { enrollmentId: Number(input.enrollmentId), sessionId: Number(input.sessionId), ...(reason ? { reason } : {}) },
  });
  return { plannedAbsence: parsePlannedAbsence(response.data, "response"), existing: response.status === 200 };
};

export const cancelPlannedAbsence = async (requester: AttendanceRequester, target: Pick<AttendancePlannedAbsence, "id" | "version">) => {
  const response = await requester.request(`${basePath}/${encodeURIComponent(target.id)}`, {
    method: "DELETE",
    body: { version: asNonNegativeInteger(target.version, "request.version") },
  });
  return parsePlannedAbsence(response.data, "response");
};

export type PlannedAbsenceQuery = { from: string; to: string; studentId?: string; status?: PlannedAbsenceStatus; signal?: AbortSignal };

export const getPlannedAbsences = async (requester: AttendanceRequester, query: PlannedAbsenceQuery) => {
  const params = new URLSearchParams({ from: query.from, to: query.to });
  if (query.studentId) params.set("studentId", query.studentId);
  if (query.status) params.set("status", query.status);
  const response = await requester.request(`${basePath}?${params.toString()}`, { signal: query.signal });
  return asArray(response.data, "response").map((item, index) => parsePlannedAbsence(item, `response[${index}]`));
};

const errorCode = (cause: unknown) => {
  if (!isApiError(cause) || !cause.details || typeof cause.details !== "object") return null;
  const code = (cause.details as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
};

/** 실패하면 성공으로 표시하지 않고 다음 행동을 안내한다. 입력은 호출한 화면이 보존한다. */
export const plannedAbsenceFailureMessage = (cause: unknown, action: "register" | "cancel") => {
  switch (errorCode(cause)) {
    case "PLANNED_ABSENCE_SESSION_PAST": return "지난 수업에는 결석 예정을 등록할 수 없어요. 출결 상태를 직접 기록해 주세요.";
    case "PLANNED_ABSENCE_SESSION_CANCELLED": return "휴강한 수업이라 결석 예정을 등록할 수 없어요.";
    case "PLANNED_ABSENCE_ATTENDANCE_RECORDED": return "이미 출결이 기록된 수업이에요. 최신 명단을 확인해 주세요.";
    case "PLANNED_ABSENCE_VERSION_CONFLICT": return "다른 곳에서 결석 예정이 바뀌었어요. 최신 명단을 확인한 뒤 다시 시도해 주세요.";
    case "PLANNED_ABSENCE_NOT_ACTIVE": return "이미 취소됐거나 출결로 처리된 결석 예정이에요. 최신 명단을 확인해 주세요.";
  }
  const status = isApiError(cause) ? cause.status : undefined;
  if (status === 403) return action === "register" ? "이 수업에 결석 예정을 등록할 권한이 없어요." : "이 결석 예정을 취소할 권한이 없어요.";
  if (status === 404) return "수업이나 학생을 찾을 수 없어요. 최신 명단을 확인해 주세요.";
  if (status === 400) return "사유는 500자까지 입력할 수 있어요.";
  return action === "register"
    ? "결석 예정을 등록하지 못했어요. 입력한 사유는 그대로 두었어요. 다시 시도해 주세요."
    : "결석 예정을 취소하지 못했어요. 다시 시도해 주세요.";
};

/** 409 응답은 명단이 바뀌었다는 뜻이라 최신 출결을 다시 불러온다. */
export const isPlannedAbsenceConflict = (cause: unknown) => isApiError(cause) && (cause.status === 409 || cause.status === 404);
