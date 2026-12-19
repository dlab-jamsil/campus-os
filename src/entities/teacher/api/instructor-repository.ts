import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { asArray, asEnum, asId, asIsoTime, asNonNegativeInteger, asNullableId, asNullableString, asRecord, asString } from "../../../shared/api/wire-contract";
import { parseAccountResponseDto, type AccountCapabilityDto } from "../../session/api/auth-dto";
import { mapAuthenticatedAccount, type AccountCapability, type AuthenticatedAccount } from "../../session/api/auth-mapper";

export type InstructorRequester = { request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> };
export type InstructorAccount = AuthenticatedAccount & { role: "teacher"; version: number };
export type IssuedInstructorAccount = { account: InstructorAccount; temporaryPassword: string };
export type InstructorEmploymentStatus = "ACTIVE" | "LEAVE" | "RETIRED";
export type InstructorAvailability = { dayOfWeek: string; startsAt: string; endsAt: string };
export type InstructorProfile = {
  accountId: string;
  displayName: string;
  phone: string;
  memo: string;
  employmentStatus: InstructorEmploymentStatus;
  courseIds: string[];
  availabilities: InstructorAvailability[];
  version: number;
};
export type InstructorClassCandidate = {
  id: string;
  semesterId: string;
  courseId: string;
  name: string;
  instructorId: string | null;
  dayOfWeek: string;
  startTime: string;
  room: string;
  version: number;
};

const capabilityToDto: Record<AccountCapability, AccountCapabilityDto> = {
  "attendance-manage": "ATTENDANCE_MANAGE",
  "student-records": "STUDENT_RECORDS",
  "feedback-write": "FEEDBACK_WRITE",
  "schedule-edit": "SCHEDULE_EDIT",
  "student-account-create": "STUDENT_ACCOUNT_CREATE",
  "materials-edit": "MATERIALS_EDIT",
};

const parseInstructor = (value: unknown): InstructorAccount => {
  const record = asRecord(value);
  const account = mapAuthenticatedAccount(parseAccountResponseDto(record));
  if (account.role !== "teacher") throw new Error("강사 계정 응답이 아닙니다.");
  return { ...account, role: "teacher", version: asNonNegativeInteger(record.version, "response.version") };
};

export const getInstructors = async (requester: InstructorRequester): Promise<InstructorAccount[]> => {
  const response = await requester.request("/v1/accounts/instructors");
  return asArray(response.data, "response").map(parseInstructor);
};

export const createInstructor = async (
  requester: InstructorRequester,
  input: { loginId: string; displayName: string },
): Promise<IssuedInstructorAccount> => {
  const response = await requester.request("/v1/accounts/instructors", { method: "POST", body: input });
  const record = asRecord(response.data);
  return {
    account: parseInstructor(record.account),
    temporaryPassword: asString(record.temporaryPassword, "response.temporaryPassword"),
  };
};

export const changeInstructorStatus = async (
  requester: InstructorRequester,
  instructor: InstructorAccount,
  active: boolean,
) => {
  const response = await requester.request(`/v1/accounts/instructors/${encodeURIComponent(instructor.id)}/status`, {
    method: "PUT",
    body: { active, version: instructor.version },
  });
  return parseInstructor(response.data);
};

/** Replaces the complete capability set. The returned DB-authoritative account is the only optimistic state applied. */
export const replaceInstructorCapabilities = async (
  requester: InstructorRequester,
  accountId: string,
  capabilities: AccountCapability[],
) => {
  const response = await requester.request(`/v1/accounts/instructors/${encodeURIComponent(accountId)}/capabilities`, {
    method: "PUT",
    body: { capabilities: capabilities.map((capability) => capabilityToDto[capability]) },
  });
  return parseInstructor(response.data);
};

const parseProfile = (value: unknown): InstructorProfile => {
  const record = asRecord(value);
  return {
    accountId: String(asId(record.accountId, "response.accountId")),
    displayName: asString(record.displayName, "response.displayName"),
    phone: asNullableString(record.phone, "response.phone") ?? "",
    memo: asNullableString(record.memo, "response.memo") ?? "",
    employmentStatus: asEnum(record.employmentStatus, ["ACTIVE", "LEAVE", "RETIRED"] as const, "response.employmentStatus"),
    courseIds: asArray(record.courses, "response.courses").map((course, index) => String(asId(asRecord(course, `response.courses[${index}]`).id, `response.courses[${index}].id`))),
    availabilities: asArray(record.availabilities, "response.availabilities").map((slot, index) => {
      const item = asRecord(slot, `response.availabilities[${index}]`);
      return {
        dayOfWeek: asString(item.dayOfWeek, `response.availabilities[${index}].dayOfWeek`),
        startsAt: asIsoTime(item.startsAt, `response.availabilities[${index}].startsAt`).slice(0, 5),
        endsAt: asIsoTime(item.endsAt, `response.availabilities[${index}].endsAt`).slice(0, 5),
      };
    }),
    version: asNonNegativeInteger(record.version, "response.version"),
  };
};

const parseClassCandidate = (value: unknown, path: string): InstructorClassCandidate => {
  const record = asRecord(value, path);
  const instructorId = asNullableId(record.instructorId, `${path}.instructorId`);
  return {
    id: String(asId(record.id, `${path}.id`)),
    semesterId: String(asId(record.semesterId, `${path}.semesterId`)),
    courseId: String(asId(record.courseId, `${path}.courseId`)),
    name: asString(record.name, `${path}.name`),
    instructorId: instructorId === null ? null : String(instructorId),
    dayOfWeek: asString(record.dayOfWeek, `${path}.dayOfWeek`),
    startTime: asIsoTime(record.startTime, `${path}.startTime`).slice(0, 5),
    room: asNullableString(record.room, `${path}.room`) ?? "",
    version: asNonNegativeInteger(record.version, `${path}.version`),
  };
};

export const getInstructorProfile = async (requester: InstructorRequester, accountId: string) => {
  const response = await requester.request(`/v1/accounts/instructors/${encodeURIComponent(accountId)}/profile`);
  return parseProfile(response.data);
};

export const updateInstructorProfile = async (
  requester: InstructorRequester,
  accountId: string,
  profile: Omit<InstructorProfile, "accountId" | "displayName">,
) => {
  const response = await requester.request(`/v1/accounts/instructors/${encodeURIComponent(accountId)}/profile`, {
    method: "PUT",
    body: {
      phone: profile.phone || null,
      memo: profile.memo || null,
      employmentStatus: profile.employmentStatus,
      courseIds: profile.courseIds.map(Number),
      availabilities: profile.availabilities,
      version: profile.version,
    },
  });
  return parseProfile(response.data);
};

export const getInstructorClassCandidates = async (requester: InstructorRequester, accountId: string) => {
  const response = await requester.request(`/v1/academic/instructors/${encodeURIComponent(accountId)}/class-candidates`);
  return asArray(response.data, "response").map((item, index) => parseClassCandidate(item, `response[${index}]`));
};

export const changeInstructorClasses = async (
  requester: InstructorRequester,
  accountId: string,
  changes: { classId: string; assigned: boolean; version: number }[],
) => {
  await requester.request(`/v1/academic/instructors/${encodeURIComponent(accountId)}/classes`, {
    method: "PUT",
    body: { changes: changes.map((change) => ({ ...change, classId: Number(change.classId) })) },
  });
  return getInstructorClassCandidates(requester, accountId);
};
