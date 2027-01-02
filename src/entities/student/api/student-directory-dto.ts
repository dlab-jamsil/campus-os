import { parseSmsConsentStatus, type SmsConsentStatus } from "../../guardian/sms-consent";
import {
  asArray,
  asBoolean,
  asEnum,
  asId,
  asIsoDate,
  asIsoInstant,
  asNullableId,
  asNullableString,
  asNonNegativeInteger,
  asRecord,
  asString,
  parsePageFields,
  type IsoDate,
  type IsoInstant,
} from "../../../shared/api/wire-contract";

export const studentStatusDtoValues = ["TEMPORARY", "ACTIVE", "WAITING", "PAUSED", "WITHDRAWN"] as const;
export const enrollmentStatusDtoValues = ["ENROLLED", "PAUSED", "TERMINATED"] as const;
export const feedbackStatusDtoValues = ["REQUIRED", "DRAFT", "SENT"] as const;
export const guardianRelationshipDtoValues = ["MOTHER", "FATHER", "GRANDMOTHER", "GRANDFATHER", "SIBLING", "OTHER"] as const;

export type StudentStatusDto = (typeof studentStatusDtoValues)[number];
const parseStudentStatus = (record: Record<string, unknown>, path: string): StudentStatusDto => {
  const status = asEnum(record.status, studentStatusDtoValues, path + ".status");
  return record.temporary !== undefined && asBoolean(record.temporary, path + ".temporary") ? "TEMPORARY" : status;
};
export type EnrollmentStatusDto = (typeof enrollmentStatusDtoValues)[number];
export type FeedbackStatusDto = (typeof feedbackStatusDtoValues)[number];
export type GuardianRelationshipDto = (typeof guardianRelationshipDtoValues)[number];

export type StudentEnrollmentDto = {
  classTimes: string[];
  enrollmentId: number;
  enrollmentStatus: EnrollmentStatusDto;
  classId: number;
  className: string;
  courseId: number;
  courseName: string;
  instructorId: number | null;
  instructorName: string | null;
};

export type StudentProgressDto = {
  progressId: number;
  courseId: number;
  stageId: number | null;
  stageName: string | null;
};

export type StudentDirectoryItemDto = {
  studentId: number;
  name: string;
  grade: string | null;
  status: StudentStatusDto;
  paymentPhone: string | null;
  scratchId: string | null;
  githubUrl: string | null;
  phone: string | null;
  email: string | null;
  schoolName: string | null;
  memo: string | null;
  primaryGuardianRelationId: number | null;
  primaryGuardianId: number | null;
  primaryGuardianName: string | null;
  primaryGuardianRelationship: GuardianRelationshipDto | null;
  primaryGuardianPhone: string | null;
  activeEnrollments: StudentEnrollmentDto[];
  progressSummaries: StudentProgressDto[];
  feedbackStatus: FeedbackStatusDto;
  latestMemo: string | null;
};

export type StudentDirectoryPageDto = {
  items: StudentDirectoryItemDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type StudentGuardianDto = {
  relationId: number;
  guardianId: number;
  name: string | null;
  phone: string;
  contactMemo: string | null;
  relationship: GuardianRelationshipDto;
  primary: boolean;
  /** null when the server omits it or sends a value this screen does not know. */
  smsConsentStatus: SmsConsentStatus | null;
};

export type StudentDetailDto = {
  studentId: number;
  name: string;
  paymentPhone: string | null;
  birthDate: IsoDate | null;
  schoolName: string | null;
  grade: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  memo: string | null;
  status: StudentStatusDto;
  guardians: StudentGuardianDto[];
  activeEnrollments: StudentEnrollmentDto[];
  progressSummaries: StudentProgressDto[];
  tabCounts: Record<string, number>;
};

export type StudentOperationDto = {
  operationLogId: number;
  createdAt: IsoInstant;
  category: string;
  authorAccountId: number | null;
  authorName: string | null;
  body: string;
};

export type StudentOperationPageDto = {
  items: StudentOperationDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

const nullableIsoDate = (value: unknown, path: string): IsoDate | null => {
  if (value === null) return null;
  return asIsoDate(value, path);
};

const enrollment = (value: unknown, path: string): StudentEnrollmentDto => {
  const record = asRecord(value, path);
  return {
    classTimes: asArray(record.classTimes ?? [], path + ".classTimes").map(value => asString(value, path + ".classTimes[]")),
    enrollmentId: asId(record.enrollmentId, `${path}.enrollmentId`),
    enrollmentStatus: asEnum(record.enrollmentStatus, enrollmentStatusDtoValues, `${path}.enrollmentStatus`),
    classId: asId(record.classId, `${path}.classId`),
    className: asString(record.className, `${path}.className`),
    courseId: asId(record.courseId, `${path}.courseId`),
    courseName: asString(record.courseName, `${path}.courseName`),
    instructorId: asNullableId(record.instructorId, `${path}.instructorId`),
    instructorName: asNullableString(record.instructorName, `${path}.instructorName`),
  };
};

const progress = (value: unknown, path: string): StudentProgressDto => {
  const record = asRecord(value, path);
  return {
    progressId: asId(record.progressId, `${path}.progressId`),
    courseId: asId(record.courseId, `${path}.courseId`),
    stageId: asNullableId(record.stageId, `${path}.stageId`),
    stageName: asNullableString(record.stageName, `${path}.stageName`),
  };
};

const directoryItem = (value: unknown, path: string): StudentDirectoryItemDto => {
  const record = asRecord(value, path);
  return {
    studentId: asId(record.studentId, `${path}.studentId`),
    name: asString(record.name, `${path}.name`),
    grade: asNullableString(record.grade, `${path}.grade`),
    status: parseStudentStatus(record, path),
    paymentPhone: asNullableString(record.paymentPhone ?? null, path + ".paymentPhone"),
    scratchId: asNullableString(record.scratchId ?? null, path + ".scratchId"),
    githubUrl: asNullableString(record.githubUrl ?? null, path + ".githubUrl"),
    phone: asNullableString(record.phone ?? null, path + ".phone"),
    email: asNullableString(record.email ?? null, path + ".email"),
    schoolName: asNullableString(record.schoolName ?? null, path + ".schoolName"),
    memo: asNullableString(record.memo ?? null, path + ".memo"),
    primaryGuardianRelationId: asNullableId(record.primaryGuardianRelationId, `${path}.primaryGuardianRelationId`),
    primaryGuardianId: asNullableId(record.primaryGuardianId, `${path}.primaryGuardianId`),
    primaryGuardianName: asNullableString(record.primaryGuardianName, `${path}.primaryGuardianName`),
    // BE #428 이전 응답에는 관계가 없을 수 있다.
    primaryGuardianRelationship: record.primaryGuardianRelationship == null ? null : asEnum(record.primaryGuardianRelationship, guardianRelationshipDtoValues, `${path}.primaryGuardianRelationship`),
    primaryGuardianPhone: asNullableString(record.primaryGuardianPhone, `${path}.primaryGuardianPhone`),
    activeEnrollments: asArray(record.activeEnrollments, `${path}.activeEnrollments`).map((item, index) => enrollment(item, `${path}.activeEnrollments[${index}]`)),
    progressSummaries: asArray(record.progressSummaries, `${path}.progressSummaries`).map((item, index) => progress(item, `${path}.progressSummaries[${index}]`)),
    feedbackStatus: asEnum(record.feedbackStatus, feedbackStatusDtoValues, `${path}.feedbackStatus`),
    latestMemo: asNullableString(record.latestMemo, `${path}.latestMemo`),
  };
};

export const parseStudentDirectoryPageDto = (value: unknown): StudentDirectoryPageDto => {
  const record = asRecord(value);
  return {
    items: asArray(record.items, "response.items").map((item, index) => directoryItem(item, `response.items[${index}]`)),
    ...parsePageFields(record, "response"),
  };
};

export const parseStudentDetailDto = (value: unknown): StudentDetailDto => {
  const record = asRecord(value);
  const counts = asRecord(record.tabCounts, "response.tabCounts");
  return {
    studentId: asId(record.studentId, "response.studentId"),
    name: asString(record.name, "response.name"),
    paymentPhone: asNullableString(record.paymentPhone ?? null, "response.paymentPhone"),
    birthDate: nullableIsoDate(record.birthDate, "response.birthDate"),
    schoolName: asNullableString(record.schoolName, "response.schoolName"),
    grade: asNullableString(record.grade, "response.grade"),
    phone: asNullableString(record.phone, "response.phone"),
    email: asNullableString(record.email, "response.email"),
    address: asNullableString(record.address, "response.address"),
    memo: asNullableString(record.memo, "response.memo"),
    status: parseStudentStatus(record, "response"),
    guardians: asArray(record.guardians, "response.guardians").map((item, index) => {
      const guardian = asRecord(item, `response.guardians[${index}]`);
      return {
        relationId: asId(guardian.relationId, `response.guardians[${index}].relationId`),
        guardianId: asId(guardian.guardianId, `response.guardians[${index}].guardianId`),
        name: asNullableString(guardian.name, `response.guardians[${index}].name`),
        phone: asString(guardian.phone, `response.guardians[${index}].phone`),
        contactMemo: asNullableString(guardian.contactMemo, `response.guardians[${index}].contactMemo`),
        relationship: asEnum(guardian.relationship, guardianRelationshipDtoValues, `response.guardians[${index}].relationship`),
        primary: asBoolean(guardian.primary, `response.guardians[${index}].primary`),
        smsConsentStatus: parseSmsConsentStatus(guardian.smsConsentStatus),
      };
    }),
    activeEnrollments: asArray(record.activeEnrollments, "response.activeEnrollments").map((item, index) => enrollment(item, `response.activeEnrollments[${index}]`)),
    progressSummaries: asArray(record.progressSummaries, "response.progressSummaries").map((item, index) => progress(item, `response.progressSummaries[${index}]`)),
    tabCounts: Object.fromEntries(Object.entries(counts).map(([key, count]) => [key, asNonNegativeInteger(count, `response.tabCounts.${key}`)])),
  };
};

export const parseStudentOperationPageDto = (value: unknown): StudentOperationPageDto => {
  const record = asRecord(value);
  return {
    items: asArray(record.items, "response.items").map((item, index) => {
      const operation = asRecord(item, `response.items[${index}]`);
      return {
        operationLogId: asId(operation.operationLogId, `response.items[${index}].operationLogId`),
        createdAt: asIsoInstant(operation.createdAt, `response.items[${index}].createdAt`),
        category: asString(operation.category, `response.items[${index}].category`),
        authorAccountId: asNullableId(operation.authorAccountId, `response.items[${index}].authorAccountId`),
        authorName: asNullableString(operation.authorName, `response.items[${index}].authorName`),
        body: asString(operation.body, `response.items[${index}].body`),
      };
    }),
    ...parsePageFields(record, "response"),
  };
};
