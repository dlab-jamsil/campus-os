import {
  asArray,
  asBoolean,
  asEnum,
  asId,
  asNullableId,
  asNonNegativeInteger,
  asRecord,
  asString,
} from "../../../shared/api/wire-contract";

export const accountRoleDtoValues = ["ADMIN", "INSTRUCTOR", "STAFF", "STUDENT"] as const;
export const accountStatusDtoValues = ["ISSUANCE_PENDING", "ACTIVE", "LOCKED", "INACTIVE"] as const;
export const accountCapabilityDtoValues = [
  "ATTENDANCE_MANAGE",
  "STUDENT_RECORDS",
  "FEEDBACK_WRITE",
  "SCHEDULE_EDIT",
  "MATERIALS_EDIT",
  "STUDENT_ACCOUNT_CREATE",
] as const;

export type AccountRoleDto = (typeof accountRoleDtoValues)[number];
export type AccountStatusDto = (typeof accountStatusDtoValues)[number];
export type AccountCapabilityDto = (typeof accountCapabilityDtoValues)[number];

export type LoginRequestDto = {
  loginId: string;
  password: string;
};

export type RefreshTokenRequestDto = {
  refreshToken: string;
};

export type TokenResponseDto = {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  passwordChangeRequired: boolean;
};

export type AccountResponseDto = {
  id: number;
  campusId: number;
  loginId: string;
  displayName: string;
  role: AccountRoleDto;
  status: AccountStatusDto;
  capabilities: AccountCapabilityDto[];
  studentId: number | null;
  active: boolean;
  locked: boolean;
  temporaryPassword: boolean;
};

export const parseTokenResponseDto = (value: unknown): TokenResponseDto => {
  const record = asRecord(value);
  return {
    accessToken: asString(record.accessToken, "response.accessToken"),
    refreshToken: asString(record.refreshToken, "response.refreshToken"),
    tokenType: asEnum(record.tokenType, ["Bearer"] as const, "response.tokenType"),
    expiresIn: asNonNegativeInteger(record.expiresIn, "response.expiresIn"),
    passwordChangeRequired: asBoolean(record.passwordChangeRequired, "response.passwordChangeRequired"),
  };
};

export const parseAccountResponseDto = (value: unknown): AccountResponseDto => {
  const record = asRecord(value);
  return {
    id: asId(record.id, "response.id"),
    campusId: asId(record.campusId, "response.campusId"),
    loginId: asString(record.loginId, "response.loginId"),
    displayName: asString(record.displayName, "response.displayName"),
    role: asEnum(record.role, accountRoleDtoValues, "response.role"),
    status: asEnum(record.status, accountStatusDtoValues, "response.status"),
    capabilities: asArray(record.capabilities, "response.capabilities").map((capability, index) =>
      asEnum(capability, accountCapabilityDtoValues, `response.capabilities[${index}]`)),
    studentId: asNullableId(record.studentId, "response.studentId"),
    active: asBoolean(record.active, "response.active"),
    locked: asBoolean(record.locked, "response.locked"),
    temporaryPassword: asBoolean(record.temporaryPassword, "response.temporaryPassword"),
  };
};
