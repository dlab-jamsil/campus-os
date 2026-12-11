import {
  asArray,
  asEnum,
  asId,
  asNonNegativeInteger,
  asNullableIsoInstant,
  asNullableString,
  asRecord,
  asString,
  parsePageFields,
  WireContractError,
  type IsoInstant,
} from "../../../shared/api/wire-contract";

export const studentAccountStatusDtoValues = ["ISSUANCE_PENDING", "ACTIVE", "LOCKED"] as const;

export type StudentAccountStatusDto = (typeof studentAccountStatusDtoValues)[number];

export type StudentAccountResponseDto = {
  accountId: number;
  studentId: number;
  studentName: string;
  grade: string | null;
  loginId: string;
  status: StudentAccountStatusDto;
  lastLoginAt: IsoInstant | null;
  instructorName: string | null;
  version: number;
};

export type StudentAccountListResponseDto = {
  items: StudentAccountResponseDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type IssuedStudentAccountResponseDto = {
  accountId: number;
  studentId: number;
  loginId: string;
  temporaryPassword: string;
  status: StudentAccountStatusDto;
  version: number;
};

export type StudentAccountIssuanceResponseDto = {
  items: IssuedStudentAccountResponseDto[];
  issuedCount: number;
};

export type TemporaryPasswordResponseDto = {
  accountId: number;
  temporaryPassword: string;
  status: StudentAccountStatusDto;
  version: number;
};

const parseStudentAccount = (value: unknown, path: string): StudentAccountResponseDto => {
  const record = asRecord(value, path);
  return {
    accountId: asId(record.accountId, `${path}.accountId`),
    studentId: asId(record.studentId, `${path}.studentId`),
    studentName: asString(record.studentName, `${path}.studentName`),
    grade: asNullableString(record.grade, `${path}.grade`),
    loginId: asString(record.loginId, `${path}.loginId`),
    status: asEnum(record.status, studentAccountStatusDtoValues, `${path}.status`),
    lastLoginAt: asNullableIsoInstant(record.lastLoginAt, `${path}.lastLoginAt`),
    instructorName: asNullableString(record.instructorName, `${path}.instructorName`),
    version: asNonNegativeInteger(record.version, `${path}.version`),
  };
};

const parseIssuedAccount = (value: unknown, path: string): IssuedStudentAccountResponseDto => {
  const record = asRecord(value, path);
  return {
    accountId: asId(record.accountId, `${path}.accountId`),
    studentId: asId(record.studentId, `${path}.studentId`),
    loginId: asString(record.loginId, `${path}.loginId`),
    temporaryPassword: asString(record.temporaryPassword, `${path}.temporaryPassword`),
    status: asEnum(record.status, studentAccountStatusDtoValues, `${path}.status`),
    version: asNonNegativeInteger(record.version, `${path}.version`),
  };
};

export const parseStudentAccountListResponse = (value: unknown): StudentAccountListResponseDto => {
  const record = asRecord(value);
  return {
    items: asArray(record.items, "response.items").map((item, index) =>
      parseStudentAccount(item, `response.items[${index}]`)),
    ...parsePageFields(record, "response"),
  };
};

export const parseStudentAccountResponse = (value: unknown): StudentAccountResponseDto =>
  parseStudentAccount(value, "response");

export const parseStudentAccountIssuanceResponse = (value: unknown): StudentAccountIssuanceResponseDto => {
  const record = asRecord(value);
  const items = asArray(record.items, "response.items").map((item, index) =>
    parseIssuedAccount(item, `response.items[${index}]`));
  const issuedCount = asNonNegativeInteger(record.issuedCount, "response.issuedCount");
  if (issuedCount !== items.length) {
    throw new WireContractError("response.issuedCount", "the same count as response.items.length");
  }
  return { items, issuedCount };
};

export const parseTemporaryPasswordResponse = (value: unknown): TemporaryPasswordResponseDto => {
  const record = asRecord(value);
  return {
    accountId: asId(record.accountId, "response.accountId"),
    temporaryPassword: asString(record.temporaryPassword, "response.temporaryPassword"),
    status: asEnum(record.status, studentAccountStatusDtoValues, "response.status"),
    version: asNonNegativeInteger(record.version, "response.version"),
  };
};
