import {
  asArray,
  asBoolean,
  asEnum,
  asNullableString,
  asId,
  asIsoDate,
  asNonNegativeInteger,
  asRecord,
  asString,
  parsePageFields,
} from "../../../shared/api/wire-contract";
import type { AuthenticatedRequester } from "./schedule-repository";

const enrollmentStatuses = ["ENROLLED", "PAUSED", "WITHDRAWN", "COMPLETED"] as const;

export type RosterStudent = {
  enrollmentId: string;
  enrollmentVersion: number;
  studentId: string;
  studentName: string;
  grade: string;
  temporary?: boolean;
  status: (typeof enrollmentStatuses)[number];
  effectiveFrom: string | null;
};

export type ClassRoster = {
  classId: string;
  activeCount: number;
  items: RosterStudent[];
};

export type ActiveEnrollmentSummary = {
  enrollmentId: string;
  enrollmentVersion: number;
  classId: string;
  className: string;
  dayOfWeek: string;
  startTime: string;
  timeConflict?: boolean;
};

export type EnrollmentCandidate = {
  studentId: string;
  name: string;
  grade: string;
  temporary?: boolean;
  activeEnrollments: ActiveEnrollmentSummary[];
  timeConflict: boolean;
};

export type EnrollmentCandidatePage = {
  items: EnrollmentCandidate[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  canCreateTemporary?: boolean;
  withdrawnMatches?: { studentId: string; name: string; grade: string | null }[];
  canCreateSeparateTemporary?: boolean;
};

export type EnrollmentChange = {
  kind: "add";
  classId: string;
  studentIds: string[];
  effectiveDate: string;
  idempotencyKey: string;
} | {
  kind: "transfer" | "remove";
  classId: string;
  sources: Array<{ enrollmentId: string; enrollmentVersion: number }>;
  effectiveDate: string;
  idempotencyKey: string;
};

export type EnrollmentChangeResult = { changedCount: number };

const numericId = (value: string, label: string) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error(`${label} 식별자가 올바르지 않습니다.`);
  return id;
};

// The server's legacy default predates recorded enrollment start dates.
const parseEnrollmentStart = (value: unknown, path: string) => {
  const date = asIsoDate(value, path);
  return date === "0001-01-01" ? null : date;
};

export const parseClassRoster = (value: unknown): ClassRoster => {
  const record = asRecord(value);
  return {
    classId: String(asId(record.classId, "response.classId")),
    activeCount: asNonNegativeInteger(record.activeCount, "response.activeCount"),
    items: asArray(record.items, "response.items").map((item, index) => {
      const path = `response.items[${index}]`;
      const row = asRecord(item, path);
      return {
        enrollmentId: String(asId(row.enrollmentId, `${path}.enrollmentId`)),
        enrollmentVersion: asNonNegativeInteger(row.enrollmentVersion, `${path}.enrollmentVersion`),
        studentId: String(asId(row.studentId, `${path}.studentId`)),
        studentName: asString(row.studentName, `${path}.studentName`),
        grade: asNullableString(row.grade, `${path}.grade`) ?? "학년 미등록",
        ...(row.temporary === undefined ? {} : { temporary: asBoolean(row.temporary, path + ".temporary") }),
        status: asEnum(row.status, enrollmentStatuses, `${path}.status`),
        effectiveFrom: parseEnrollmentStart(row.effectiveFrom, `${path}.effectiveFrom`),
      };
    }),
  };
};

const parseActiveEnrollment = (value: unknown, path: string): ActiveEnrollmentSummary => {
  const record = asRecord(value, path);
  return {
    enrollmentId: String(asId(record.enrollmentId, `${path}.enrollmentId`)),
    enrollmentVersion: asNonNegativeInteger(record.enrollmentVersion, `${path}.enrollmentVersion`),
    classId: String(asId(record.classId, `${path}.classId`)),
    className: asString(record.className, `${path}.className`),
    dayOfWeek: asString(record.dayOfWeek, `${path}.dayOfWeek`),
    ...(record.timeConflict === undefined ? {} : { timeConflict: asBoolean(record.timeConflict, path + ".timeConflict") }),
    startTime: asString(record.startTime, `${path}.startTime`),
  };
};

export const parseEnrollmentCandidatePage = (value: unknown): EnrollmentCandidatePage => {
  const record = asRecord(value);
  return {
    items: asArray(record.content, "response.content").map((item, index) => {
      const path = `response.content[${index}]`;
      const row = asRecord(item, path);
      return {
        studentId: String(asId(row.studentId, `${path}.studentId`)),
        name: asString(row.name, `${path}.name`),
        grade: asNullableString(row.grade, `${path}.grade`) ?? "학년 미등록",
        ...(row.temporary === undefined ? {} : { temporary: asBoolean(row.temporary, path + ".temporary") }),
        activeEnrollments: asArray(row.activeEnrollments, `${path}.activeEnrollments`).map((enrollment, enrollmentIndex) =>
          parseActiveEnrollment(enrollment, `${path}.activeEnrollments[${enrollmentIndex}]`)),
        timeConflict: asBoolean(row.timeConflict, `${path}.timeConflict`),
      };
    }),
    ...parsePageFields(record, "response"),
    withdrawnMatches: asArray(record.withdrawnMatches === undefined ? [] : record.withdrawnMatches, "response.withdrawnMatches").map((item, index) => {
      const path = `response.withdrawnMatches[${index}]`;
      const row = asRecord(item, path);
      return {
        studentId: String(asId(row.studentId, `${path}.studentId`)),
        name: asString(row.name, `${path}.name`),
        grade: asNullableString(row.grade ?? null, `${path}.grade`),
      };
    }),
    canCreateSeparateTemporary: record.canCreateSeparateTemporary === undefined ? false : asBoolean(record.canCreateSeparateTemporary, "response.canCreateSeparateTemporary"),
    ...(record.canCreateTemporary === undefined ? {} : { canCreateTemporary: asBoolean(record.canCreateTemporary, "response.canCreateTemporary") }),
  };
};

const parseChangeResult = (value: unknown): EnrollmentChangeResult => {
  const record = asRecord(value);
  const items = asArray(record.items, "response.items");
  items.forEach((item, index) => {
    const row = asRecord(item, `response.items[${index}]`);
    if (row.source !== null) asRecord(row.source, `response.items[${index}].source`);
    if (row.target !== null) asRecord(row.target, `response.items[${index}].target`);
  });
  return { changedCount: items.length };
};

export const getClassRoster = async (requester: AuthenticatedRequester, classId: string) => {
  const response = await requester.request(`/v1/academic/classes/${numericId(classId, "수업")}/roster`);
  return parseClassRoster(response.data);
};

export type CandidateSearch = { classId: string; query: string; sessionId?: string; page?: number; size?: number; signal?: AbortSignal };
export type SessionStudentChange = { classId: string; sessionId: string; studentId: string; included: boolean };
export type TemporaryStudentInput = { classId: string; sessionId?: string; name: string; idempotencyKey: string; confirmNewStudent?: boolean };

export async function setSessionStudent(requester: AuthenticatedRequester, input: SessionStudentChange) {
  const path = `/v1/academic/classes/${numericId(input.classId,"수업")}/sessions/${numericId(input.sessionId,"회차")}/students/${numericId(input.studentId,"학생")}`;
  await requester.request(path, { method: "PUT", body: { included: input.included } });
}

export async function createTemporaryStudent(requester: AuthenticatedRequester, input: TemporaryStudentInput) {
  await requester.request(`/v1/academic/classes/${numericId(input.classId,"수업")}/temporary-students`, {
    method: "POST",
    body: {
      name: input.name, sessionId: input.sessionId ? numericId(input.sessionId,"회차") : null, idempotencyKey: input.idempotencyKey,
      ...(input.confirmNewStudent ? { confirmNewStudent: true } : {}),
    },
  });
}

export const getEnrollmentCandidates = async (requester: AuthenticatedRequester, input: CandidateSearch) => {
  const params = new URLSearchParams({
    query: input.query.trim(), page: String(input.page ?? 0), size: String(input.size ?? 30),
  });
  if (input.sessionId) params.set("sessionId", String(numericId(input.sessionId, "회차")));
  const response = await requester.request(`/v1/academic/classes/${numericId(input.classId, "수업")}/enrollment-candidates?${params}`, { signal: input.signal });
  return parseEnrollmentCandidatePage(response.data);
};

export const changeEnrollments = async (requester: AuthenticatedRequester, input: EnrollmentChange) => {
  const classId = numericId(input.classId, "수업");
  const isBatch = input.kind === "add" ? input.studentIds.length > 1 : input.sources.length > 1;
  const resource = input.kind === "add" ? "enrollments" : input.kind === "transfer" ? "enrollment-transfers" : "enrollment-removals";
  const body = input.kind === "add"
    ? (() => {
      const studentIds = input.studentIds.map((id) => numericId(id, "학생"));
      return isBatch ? { studentIds } : { studentId: studentIds[0] };
    })()
    : (() => {
      const sources = input.sources.map((source) => ({ enrollmentId: numericId(source.enrollmentId, "수강"), sourceVersion: source.enrollmentVersion }));
      return isBatch ? { sources } : { source: sources[0] };
    })();
  const response = await requester.request(`/v1/academic/classes/${classId}/${resource}${isBatch ? "/batch" : ""}`, {
    method: "POST",
    body: { ...body, effectiveDate: input.effectiveDate, idempotencyKey: input.idempotencyKey },
  });
  return parseChangeResult(response.data);
};
