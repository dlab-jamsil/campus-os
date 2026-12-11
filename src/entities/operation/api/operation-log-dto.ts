import {
  asArray,
  asBoolean,
  asEnum,
  asId,
  asIsoInstant,
  asNonNegativeInteger,
  asNullableId,
  asNullableIsoInstant,
  asNullableString,
  asRecord,
  asString,
  parsePageFields,
  WireContractError,
  type IsoInstant,
  type PageDto,
} from "../../../shared/api/wire-contract";

export const operationCategoryDtoValues = ["GENERAL", "CONSULTATION", "CLASS", "FACILITY", "NOTICE"] as const;
export const operationTypeDtoValues = [
  "GENERAL",
  "FACILITY",
  "CLASS_NOTE",
  "GUARDIAN_CONTACT",
  "STUDENT_ABSENCE",
  "MAKEUP_REQUEST",
  "INSTRUCTOR_HANDOFF",
  "CLASS_CANCELLATION",
  "MAKEUP_CLASS",
] as const;
export const mentionableRoleDtoValues = ["ADMIN", "STAFF", "INSTRUCTOR"] as const;

export type OperationCategoryDto = (typeof operationCategoryDtoValues)[number];
export type OperationTypeDto = (typeof operationTypeDtoValues)[number];
export type MentionableRoleDto = (typeof mentionableRoleDtoValues)[number];

export type MentionedAccountDto = {
  accountId: number;
  displayName: string;
  confirmedAt: IsoInstant | null;
};

export type OperationLogDto = {
  id: number;
  version: number;
  category: OperationCategoryDto;
  type: OperationTypeDto;
  content: string;
  authorAccountId: number;
  authorName: string;
  relatedStudentId: number | null;
  relatedStudentName: string | null;
  mentionedAccountIds: number[];
  mentionedAccounts: MentionedAccountDto[];
  confirmedAt: IsoInstant | null;
  canConfirm: boolean;
  canEdit: boolean;
  occurredAt: IsoInstant;
  createdAt: IsoInstant;
};

export type OperationLogPageDto = PageDto<OperationLogDto>;

export type MentionableAccountDto = {
  accountId: number;
  displayName: string;
  role: MentionableRoleDto;
};

export type OperationStudentCandidateDto = {
  studentId: number;
  name: string;
  grade: string | null;
};

export type OperationStudentCandidatePageDto = PageDto<OperationStudentCandidateDto>;

const parseMentionedAccount = (value: unknown, path: string): MentionedAccountDto => {
  const record = asRecord(value, path);
  return {
    accountId: asId(record.accountId, `${path}.accountId`),
    displayName: asString(record.displayName, `${path}.displayName`),
    confirmedAt: asNullableIsoInstant(record.confirmedAt, `${path}.confirmedAt`),
  };
};

export const parseOperationLogDto = (value: unknown, path = "response"): OperationLogDto => {
  const record = asRecord(value, path);
  const result = {
    id: asId(record.id, `${path}.id`),
    version: asNonNegativeInteger(record.version, `${path}.version`),
    category: asEnum(record.category, operationCategoryDtoValues, `${path}.category`),
    type: asEnum(record.type, operationTypeDtoValues, `${path}.type`),
    content: asString(record.content, `${path}.content`),
    authorAccountId: asId(record.authorAccountId, `${path}.authorAccountId`),
    authorName: asString(record.authorName, `${path}.authorName`),
    relatedStudentId: asNullableId(record.relatedStudentId, `${path}.relatedStudentId`),
    relatedStudentName: asNullableString(record.relatedStudentName, `${path}.relatedStudentName`),
    mentionedAccountIds: asArray(record.mentionedAccountIds, `${path}.mentionedAccountIds`).map((id, index) =>
      asId(id, `${path}.mentionedAccountIds[${index}]`)),
    mentionedAccounts: asArray(record.mentionedAccounts, `${path}.mentionedAccounts`).map((item, index) =>
      parseMentionedAccount(item, `${path}.mentionedAccounts[${index}]`)),
    confirmedAt: asNullableIsoInstant(record.confirmedAt, `${path}.confirmedAt`),
    canConfirm: asBoolean(record.canConfirm, `${path}.canConfirm`),
    canEdit: asBoolean(record.canEdit, `${path}.canEdit`),
    occurredAt: asIsoInstant(record.occurredAt, `${path}.occurredAt`),
    createdAt: asIsoInstant(record.createdAt, `${path}.createdAt`),
  };
  const mentionedIds = new Set(result.mentionedAccountIds);
  const snapshotIds = new Set(result.mentionedAccounts.map((account) => account.accountId));
  if (mentionedIds.size !== result.mentionedAccountIds.length || snapshotIds.size !== result.mentionedAccounts.length || mentionedIds.size !== snapshotIds.size || [...mentionedIds].some((id) => !snapshotIds.has(id))) throw new WireContractError(`${path}.mentionedAccounts`, "the same unique account IDs as mentionedAccountIds");
  if ((result.relatedStudentId === null) !== (result.relatedStudentName === null)) throw new WireContractError(`${path}.relatedStudentName`, "null exactly when relatedStudentId is null");
  return result;
};

export const parseOperationLogPageDto = (value: unknown): OperationLogPageDto => {
  const record = asRecord(value);
  return {
    items: asArray(record.items, "response.items").map((item, index) =>
      parseOperationLogDto(item, `response.items[${index}]`)),
    ...parsePageFields(record, "response"),
  };
};

export const parseMentionableAccountsDto = (value: unknown): MentionableAccountDto[] =>
  asArray(value, "response").map((item, index) => {
    const path = `response[${index}]`;
    const record = asRecord(item, path);
    return {
      accountId: asId(record.accountId, `${path}.accountId`),
      displayName: asString(record.displayName, `${path}.displayName`),
      role: asEnum(record.role, mentionableRoleDtoValues, `${path}.role`),
    };
  });

export const parseOperationStudentCandidatePageDto = (value: unknown): OperationStudentCandidatePageDto => {
  const record = asRecord(value);
  return {
    items: asArray(record.items, "response.items").map((item, index) => {
      const path = `response.items[${index}]`;
      const candidate = asRecord(item, path);
      return {
        studentId: asId(candidate.studentId, `${path}.studentId`),
        name: asString(candidate.name, `${path}.name`),
        grade: asNullableString(candidate.grade, `${path}.grade`),
      };
    }),
    ...parsePageFields(record, "response"),
  };
};
