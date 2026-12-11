import { asArray, asBoolean, asEnum, asId, asIsoDate, asIsoInstant, asNonNegativeInteger, asNullableId, asNullableString, asRecord, asString } from "../../../shared/api/wire-contract";
import type { StudentRequester } from "./student-directory-repository";

const nullableDate = (value: unknown, path: string) => value === null ? null : asIsoDate(value, path);
const id = (value: unknown, path: string) => String(asId(value, path));
const nullableId = (value: unknown, path: string) => { const parsed = asNullableId(value, path); return parsed === null ? null : String(parsed); };
const states = ["SCHEDULED", "ACTIVE", "COMPLETED", "CANCELLED", "BLOCKED"] as const;
const failureCodes = ["CLASS_CANCELLED", "SEMESTER_DELETED", "SEMESTER_ENDED", "ENROLLMENT_ENDED", "ENROLLMENT_ALREADY_TRANSFERRED", "ENROLLMENT_ALREADY_ACTIVE", "ENROLLMENT_TIME_CONFLICT", "STUDENT_WITHDRAWN"] as const;
const failure = (value: unknown, path: string) => value === null ? null : asEnum(value, failureCodes, path);
const parseEnrollment = (value: unknown, path: string) => {
  const r = asRecord(value, path);
  return { id: id(r.enrollmentId, `${path}.enrollmentId`), version: asNonNegativeInteger(r.version, `${path}.version`), classId: id(r.classId, `${path}.classId`), className: asString(r.className, `${path}.className`),
    status: asEnum(r.status, ["ENROLLED", "PAUSED", "WITHDRAWN", "COMPLETED"] as const, `${path}.status`), effectiveFrom: asIsoDate(r.effectiveFrom, `${path}.effectiveFrom`), effectiveTo: nullableDate(r.effectiveTo, `${path}.effectiveTo`), sourceEnrollmentId: nullableId(r.sourceEnrollmentId, `${path}.sourceEnrollmentId`) };
};
export const parseStudentLifecycle = (value: unknown) => {
  const r = asRecord(value);
  return {
    studentId: id(r.studentId, "response.studentId"), status: asEnum(r.status, ["ACTIVE", "WAITING", "PAUSED", "WITHDRAWN"] as const, "response.status"), version: asNonNegativeInteger(r.version, "response.version"),
    enrollments: asArray(r.enrollments, "response.enrollments").map((item, i) => parseEnrollment(item, `response.enrollments[${i}]`)),
    periods: asArray(r.periods, "response.periods").map((item, i) => {
      const p = `response.periods[${i}]`; const row = asRecord(item, p);
      return { id: id(row.id, `${p}.id`), kind: asEnum(row.kind, ["PAUSE", "WITHDRAWAL"] as const, `${p}.kind`), startDate: asIsoDate(row.startDate, `${p}.startDate`), returnDate: nullableDate(row.returnDate, `${p}.returnDate`), endDate: nullableDate(row.endDate, `${p}.endDate`), holdSeat: asBoolean(row.holdSeat, `${p}.holdSeat`), reason: asNullableString(row.reason, `${p}.reason`), state: asEnum(row.state, states, `${p}.state`), failureCode: failure(row.failureCode, `${p}.failureCode`), version: asNonNegativeInteger(row.version, `${p}.version`), enrollments: asArray(row.enrollments, `${p}.enrollments`).map((e, n) => parseEnrollment(e, `${p}.enrollments[${n}]`)) };
    }),
    history: asArray(r.history, "response.history").map((item, i) => {
      const p = `response.history[${i}]`; const row = asRecord(item, p);
      return { id: id(row.id, `${p}.id`), periodId: id(row.periodId, `${p}.periodId`), action: asEnum(row.action, ["SCHEDULED", "STARTED", "CANCELLED", "RETURN_BLOCKED", "WITHDRAWN", "RETURNED", "REACTIVATED"] as const, `${p}.action`), effectiveDate: asIsoDate(row.effectiveDate, `${p}.effectiveDate`), actorAccountId: nullableId(row.actorAccountId, `${p}.actorAccountId`), failureCode: failure(row.failureCode, `${p}.failureCode`), occurredAt: asIsoInstant(row.occurredAt, `${p}.occurredAt`) };
    }),
  };
};
export type StudentLifecycle = ReturnType<typeof parseStudentLifecycle>;
export type StudentStatusPeriod = StudentLifecycle["periods"][number];
export type LifecycleInput = { studentId: string; idempotencyKey: string } & (
  | { action: "pauses"; studentVersion: number; startDate: string; returnDate: string | null; holdSeat: boolean; reason: string | null }
  | { action: "withdrawals"; studentVersion: number; lastClassDate: string; reason: string | null }
  | { action: "returns"; periodId: string; version: number; returnDate: string; transfers: { enrollmentId: string; targetClassId: string }[] }
  | { action: "status-cancellations"; periodId: string; version: number }
);
export const getStudentLifecycle = async (requester: StudentRequester, studentId: string, signal?: AbortSignal) => {
  const response = await requester.request(`/v1/students/${encodeURIComponent(studentId)}/lifecycle`, { signal });
  return parseStudentLifecycle(response.data);
};
export const changeStudentLifecycle = async (requester: StudentRequester, input: LifecycleInput) => {
  const { studentId, action, ...payload } = input;
  const body = { ...payload, ...("periodId" in payload ? { periodId: Number(payload.periodId) } : {}), ...("transfers" in payload ? { transfers: payload.transfers.map((t) => ({ enrollmentId: Number(t.enrollmentId), targetClassId: Number(t.targetClassId) })) } : {}) };
  const response = await requester.request(`/v1/students/${encodeURIComponent(studentId)}/${action}`, { method: "POST", body });
  return parseStudentLifecycle(response.data);
};
export const getSeatHolds = async (requester: StudentRequester, classId: string, from: string, to: string, signal?: AbortSignal) => {
  const response = await requester.request(`/v1/academic/classes/${encodeURIComponent(classId)}/seat-holds?${new URLSearchParams({ from, to })}`, { signal });
  return asArray(response.data, "response").map((value, i) => {
    const p = `response[${i}]`; const r = asRecord(value, p);
    return { code: asEnum(r.code, ["SEAT_HELD"] as const, `${p}.code`), periodId: id(r.periodId, `${p}.periodId`), studentId: id(r.studentId, `${p}.studentId`), enrollmentId: id(r.enrollmentId, `${p}.enrollmentId`), startDate: asIsoDate(r.startDate, `${p}.startDate`), returnDate: nullableDate(r.returnDate, `${p}.returnDate`), endDate: nullableDate(r.endDate, `${p}.endDate`) };
  });
};
export type SeatHold = Awaited<ReturnType<typeof getSeatHolds>>[number];

export type SeatHoldLoader = (classId: string, from: string, to: string, signal?: AbortSignal) => Promise<SeatHold[]>;
