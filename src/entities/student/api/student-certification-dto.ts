import {
  asArray,
  asBoolean,
  asEnum,
  asId,
  asIsoDate,
  asIsoInstant,
  asNullableString,
  asNonNegativeInteger,
  asRecord,
  asString,
  parsePageFields,
  type IsoDate,
  type IsoInstant,
} from "../../../shared/api/wire-contract";

export const certificationStatusDtoValues = ["PLANNED", "PREPARING", "APPLIED", "ACQUIRED"] as const;
export type CertificationStatusDto = (typeof certificationStatusDtoValues)[number];

export type CertificationMasterDto = {
  id: number;
  code: string;
  name: string;
  issuer: string | null;
  description: string | null;
  informationUrl: string | null;
  active: boolean;
  version: number;
  createdAt: IsoInstant;
  updatedAt: IsoInstant;
};

export type StudentCertificationCatalogDto = {
  certificationId: number;
  name: string;
  issuer: string | null;
  description: string | null;
  informationUrl: string | null;
  status: CertificationStatusDto | null;
  targetDate: IsoDate | null;
  acquiredAt: IsoDate | null;
};

export type StudentCertificationDto = {
  studentCertificationId: number;
  certificationId: number;
  certificationCode: string;
  certificationName: string;
  status: CertificationStatusDto;
  targetDate: IsoDate | null;
  acquiredAt: IsoDate | null;
  memo: string | null;
  version: number;
  createdAt: IsoInstant;
  updatedAt: IsoInstant;
};

const nullableDate = (value: unknown, path: string): IsoDate | null => value === null ? null : asIsoDate(value, path);

const master = (value: unknown, path: string): CertificationMasterDto => {
  const record = asRecord(value, path);
  return {
    id: asId(record.id, `${path}.id`),
    code: asString(record.code, `${path}.code`),
    name: asString(record.name, `${path}.name`),
    issuer: asNullableString(record.issuer, `${path}.issuer`),
    description: asNullableString(record.description, `${path}.description`),
    informationUrl: asNullableString(record.informationUrl, `${path}.informationUrl`),
    active: asBoolean(record.active, `${path}.active`),
    version: asNonNegativeInteger(record.version, `${path}.version`),
    createdAt: asIsoInstant(record.createdAt, `${path}.createdAt`),
    updatedAt: asIsoInstant(record.updatedAt, `${path}.updatedAt`),
  };
};

const catalogItem = (value: unknown, path: string): StudentCertificationCatalogDto => {
  const record = asRecord(value, path);
  return {
    certificationId: asId(record.certificationId, `${path}.certificationId`),
    name: asString(record.name, `${path}.name`),
    issuer: asNullableString(record.issuer, `${path}.issuer`),
    description: asNullableString(record.description, `${path}.description`),
    informationUrl: asNullableString(record.informationUrl, `${path}.informationUrl`),
    status: record.status === null ? null : asEnum(record.status, certificationStatusDtoValues, `${path}.status`),
    targetDate: nullableDate(record.targetDate, `${path}.targetDate`),
    acquiredAt: nullableDate(record.acquiredAt, `${path}.acquiredAt`),
  };
};

const studentCertification = (value: unknown, path: string, commandResponse = false): StudentCertificationDto => {
  const record = asRecord(value, path);
  return {
    studentCertificationId: asId(commandResponse ? record.id : record.studentCertificationId, `${path}.${commandResponse ? "id" : "studentCertificationId"}`),
    certificationId: asId(record.certificationId, `${path}.certificationId`),
    certificationCode: asString(record.certificationCode, `${path}.certificationCode`),
    certificationName: asString(record.certificationName, `${path}.certificationName`),
    status: asEnum(record.status, certificationStatusDtoValues, `${path}.status`),
    targetDate: nullableDate(record.targetDate, `${path}.targetDate`),
    acquiredAt: nullableDate(record.acquiredAt, `${path}.acquiredAt`),
    memo: asNullableString(record.memo, `${path}.memo`),
    version: asNonNegativeInteger(record.version, `${path}.version`),
    createdAt: asIsoInstant(record.createdAt, `${path}.createdAt`),
    updatedAt: asIsoInstant(record.updatedAt, `${path}.updatedAt`),
  };
};

export const parseCertificationMastersDto = (value: unknown) => asArray(value, "response").map((item, index) => master(item, `response[${index}]`));

export const parseStudentCertificationCatalogDto = (value: unknown) => asArray(value, "response").map((item, index) => catalogItem(item, `response[${index}]`));

export const parseStudentCertificationPageDto = (value: unknown) => {
  const record = asRecord(value);
  return {
    items: asArray(record.items, "response.items").map((item, index) => studentCertification(item, `response.items[${index}]`)),
    ...parsePageFields(record, "response"),
  };
};

export const parseStudentCertificationCommandDto = (value: unknown) => studentCertification(value, "response", true);
