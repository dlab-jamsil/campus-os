import {
  asBoolean,
  asId,
  asIsoInstant,
  asNonNegativeInteger,
  asNullableIsoInstant,
  asNullableString,
  asRecord,
  asString,
  parsePageFields,
  type IsoInstant,
  WireContractError,
} from "../../../shared/api/wire-contract";

export type StudentExternalAccountDto = {
  id: number;
  studentId: number;
  siteName: string;
  loginUrl: string;
  loginId: string;
  accountAlias: string | null;
  passwordResetUrl: string | null;
  internalMemo: string | null;
  hasSecret: boolean;
  lastVerifiedAt: IsoInstant | null;
  displayOrder: number;
  active: boolean;
  version: number;
  createdAt: IsoInstant;
  updatedAt: IsoInstant;
};

const asHttpUrl = (value: unknown, path: string): string => {
  const parsed = asString(value, path);
  try {
    const url = new URL(parsed);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
    return url.toString();
  } catch {
    throw new WireContractError(path, "HTTP(S) URL");
  }
};

const asNullableHttpUrl = (value: unknown, path: string): string | null =>
  value === null ? null : asHttpUrl(value, path);

const parseStudentExternalAccountDtoAt = (
  value: unknown,
  path: string,
): StudentExternalAccountDto => {
  const record = asRecord(value, path);
  return {
    id: asId(record.id, `${path}.id`),
    studentId: asId(record.studentId, `${path}.studentId`),
    siteName: asString(record.siteName, `${path}.siteName`),
    loginUrl: asHttpUrl(record.loginUrl, `${path}.loginUrl`),
    loginId: asString(record.loginId, `${path}.loginId`),
    accountAlias: asNullableString(record.accountAlias, `${path}.accountAlias`),
    passwordResetUrl: asNullableHttpUrl(record.passwordResetUrl, `${path}.passwordResetUrl`),
    internalMemo: asNullableString(record.internalMemo, `${path}.internalMemo`),
    hasSecret: asBoolean(record.hasSecret, `${path}.hasSecret`),
    lastVerifiedAt: asNullableIsoInstant(record.lastVerifiedAt, `${path}.lastVerifiedAt`),
    displayOrder: asNonNegativeInteger(record.displayOrder, `${path}.displayOrder`),
    active: asBoolean(record.active, `${path}.active`),
    version: asNonNegativeInteger(record.version, `${path}.version`),
    createdAt: asIsoInstant(record.createdAt, `${path}.createdAt`),
    updatedAt: asIsoInstant(record.updatedAt, `${path}.updatedAt`),
  };
};

export const parseStudentExternalAccountDto = (value: unknown) =>
  parseStudentExternalAccountDtoAt(value, "response");

export const parseStudentExternalAccountPageDto = (value: unknown) => {
  const record = asRecord(value);
  if (!Array.isArray(record.items)) throw new Error("response.items: expected array");
  return {
    ...parsePageFields(record, "response"),
    items: record.items.map((item, index) =>
      parseStudentExternalAccountDtoAt(item, `response.items[${index}]`)),
  };
};
