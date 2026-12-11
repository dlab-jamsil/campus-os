import { asArray, asBoolean, asEnum, asId, asIsoInstant, asNullableIsoInstant, asNullableString, asNonNegativeInteger, asRecord, asString } from "../../../shared/api/wire-contract";
import type { MessageCampaign, MessageCampaignPage, MessageDelivery, MessageTemplate, MessageTemplateProviderBinding, MessageBindingEvent } from "../message-models";

const campaignStatuses = ["DRAFT", "SCHEDULED", "SENDING", "COMPLETED", "PARTIALLY_FAILED", "FAILED"] as const;
const deliveryStatuses = ["PENDING", "SENDING", "SENT", "FAILED", "UNKNOWN"] as const;
const targetTypes = ["STUDENT", "CUSTOM", "CLASS", "ABSENT_STUDENTS", "ALL"] as const;
const templateChannels = ["TEXT", "ALIMTALK", "FRIENDTALK", "RCS_TEMPLATE"] as const;
const templateProviderStatuses = ["UNLINKED", "PENDING", "APPROVED", "REJECTED", "SUSPENDED", "UNKNOWN"] as const;

export const parseMessageDelivery = (value: unknown, path = "response"): MessageDelivery => {
  const row = asRecord(value, path);
  return {
    id: String(asId(row.id, `${path}.id`)), studentId: String(asId(row.studentId, `${path}.studentId`)), studentName: asString(row.studentName, `${path}.studentName`),
    guardianRelationId: String(asId(row.guardianRelationId, `${path}.guardianRelationId`)), guardianId: String(asId(row.guardianId, `${path}.guardianId`)), guardianName: asNullableString(row.guardianName ?? null, `${path}.guardianName`), guardianRelationship: asNullableString(row.guardianRelationship ?? null, `${path}.guardianRelationship`),
    channel: row.channel === undefined ? undefined : asEnum(row.channel, ["SMS", "LMS", "ALIMTALK", "FRIENDTALK", "RCS_TEMPLATE"] as const, `${path}.channel`),
    providerReferenceKey: asNullableString(row.providerReferenceKey ?? null, `${path}.providerReferenceKey`),
    fallbackOfDeliveryId: row.fallbackOfDeliveryId == null ? null : String(asId(row.fallbackOfDeliveryId, `${path}.fallbackOfDeliveryId`)),
    fallbackDeliveryId: row.fallbackDeliveryId == null ? null : String(asId(row.fallbackDeliveryId, `${path}.fallbackDeliveryId`)),
    providerResendAllowed: asBoolean(row.providerResendAllowed ?? false, `${path}.providerResendAllowed`),
    maskedPhone: asString(row.maskedPhone, `${path}.maskedPhone`), content: asString(row.content, `${path}.content`), status: asEnum(row.status, deliveryStatuses, `${path}.status`),
    failureReason: asNullableString(row.failureReason, `${path}.failureReason`), attemptCount: asNonNegativeInteger(row.attemptCount, `${path}.attemptCount`), retryable: asBoolean(row.retryable, `${path}.retryable`), sentAt: asNullableIsoInstant(row.sentAt, `${path}.sentAt`), version: asNonNegativeInteger(row.version, `${path}.version`),
  };
};
export const parseMessageCampaign = (value: unknown, path = "response"): MessageCampaign => {
  const row = asRecord(value, path);
  return {
    id: String(asId(row.id, `${path}.id`)), idempotencyKey: asString(row.idempotencyKey, `${path}.idempotencyKey`), title: asString(row.title, `${path}.title`), targetType: asEnum(row.targetType, targetTypes, `${path}.targetType`), templateName: asNullableString(row.templateName, `${path}.templateName`), content: asString(row.content, `${path}.content`), status: asEnum(row.status, campaignStatuses, `${path}.status`),
    unusualRecipientCount: row.unusualRecipientCount === undefined ? undefined : asBoolean(row.unusualRecipientCount, `${path}.unusualRecipientCount`),
    recipientCountAverage: row.recipientCountAverage == null ? null : parseAverage(row.recipientCountAverage),
    recipientCountSampleSize: row.recipientCountSampleSize === undefined ? undefined : asNonNegativeInteger(row.recipientCountSampleSize, `${path}.recipientCountSampleSize`),
    recipientCount: asNonNegativeInteger(row.recipientCount, `${path}.recipientCount`), sentCount: asNonNegativeInteger(row.sentCount, `${path}.sentCount`), sentAt: asNullableIsoInstant(row.sentAt, `${path}.sentAt`), scheduledAt: asNullableIsoInstant(row.scheduledAt, `${path}.scheduledAt`), createdAt: asIsoInstant(row.createdAt, `${path}.createdAt`), version: asNonNegativeInteger(row.version, `${path}.version`), recipients: asArray(row.recipients, `${path}.recipients`).map((item, index) => parseMessageDelivery(item, `${path}.recipients[${index}]`)),
  };
};
export const parseMessageCampaignPage = (value: unknown): MessageCampaignPage => {
  const row = asRecord(value);
  return { items: asArray(row.content, "response.content").map((item, index) => parseMessageCampaign(item, `response.content[${index}]`)), page: asNonNegativeInteger(row.page, "response.page"), size: asNonNegativeInteger(row.size, "response.size"), totalElements: asNonNegativeInteger(row.totalElements, "response.totalElements"), totalPages: asNonNegativeInteger(row.totalPages, "response.totalPages") };
};
const parseProviderBinding = (value: unknown, path: string): MessageTemplateProviderBinding | null => {
  if (value === null) return null;
  const row = asRecord(value, path);
  return {
    id: String(asId(row.id, `${path}.id`)),
    provider: asEnum(row.provider, ["PPURIO"] as const, `${path}.provider`),
    channel: asEnum(row.channel, templateChannels, `${path}.channel`),
    providerTemplateId: asNullableString(row.providerTemplateId, `${path}.providerTemplateId`),
    status: asEnum(row.status, templateProviderStatuses, `${path}.status`),
    revision: asNonNegativeInteger(row.revision ?? 1, `${path}.revision`),
    statusReason: asNullableString(row.statusReason ?? null, `${path}.statusReason`),
    statusChangedAt: asNullableIsoInstant(row.statusChangedAt ?? null, `${path}.statusChangedAt`),
    approvedContent: asNullableString(row.approvedContent ?? null, `${path}.approvedContent`),
    approvedFallbackContent: asNullableString(row.approvedFallbackContent ?? null, `${path}.approvedFallbackContent`),
    providerRevision: asNullableString(row.providerRevision, `${path}.providerRevision`),
    lastSyncedAt: asNullableIsoInstant(row.lastSyncedAt, `${path}.lastSyncedAt`),
    failureCode: asNullableString(row.failureCode, `${path}.failureCode`),
    version: asNonNegativeInteger(row.version, `${path}.version`),
  };
};
export const parseMessageTemplate = (value: unknown, path = "response"): MessageTemplate => {
  const row = asRecord(value, path);
  return {
    id: String(asId(row.id, `${path}.id`)), code: asString(row.code, `${path}.code`), name: asString(row.name, `${path}.name`), content: asString(row.content, `${path}.content`),
    channel: asEnum(row.channel, templateChannels, `${path}.channel`), providerBinding: parseProviderBinding(row.providerBinding, `${path}.providerBinding`),
    fallbackContent: asNullableString(row.fallbackContent ?? null, `${path}.fallbackContent`),
    defaultChannelPolicy: row.defaultChannelPolicy === "SMS_FIRST" ? "SMS_ONLY" : asEnum(row.defaultChannelPolicy ?? (row.channel === "ALIMTALK" ? "ALIMTALK_FIRST" : "SMS_ONLY"), ["ALIMTALK_FIRST", "ALIMTALK_ONLY", "SMS_ONLY"] as const, `${path}.defaultChannelPolicy`),
    purpose: asEnum(row.purpose ?? "INFORMATIONAL", ["INFORMATIONAL", "ADVERTISING"] as const, `${path}.purpose`),
    variableBindings: Object.fromEntries(Object.entries(asRecord(row.variableBindings ?? {}, `${path}.variableBindings`)).map(([key, value]) => [key, asEnum(value, ["STUDENT_NAME", "GUARDIAN_NAME", "SEMESTER_NAME", "CLASS_NAME"] as const, `${path}.variableBindings.${key}`)])),
    variables: row.variables === undefined ? undefined : asArray(row.variables, `${path}.variables`).map((item, index) => asString(item, `${path}.variables[${index}]`)),
    alimtalkSendable: asBoolean(row.alimtalkSendable ?? false, `${path}.alimtalkSendable`),
    active: asBoolean(row.active, `${path}.active`), version: asNonNegativeInteger(row.version, `${path}.version`),
  };
};
export const parseMessageTemplates = (value: unknown) => asArray(value, "response").map((item, index) => parseMessageTemplate(item, `response[${index}]`));

export const parseMessageBindingEvents = (value: unknown): MessageBindingEvent[] => asArray(value, "response").map((item, index) => {
  const path = `response[${index}]`; const row = asRecord(item, path);
  return { id: String(asId(row.id, `${path}.id`)), revision: asNonNegativeInteger(row.revision, `${path}.revision`), action: asString(row.action, `${path}.action`), status: asEnum(row.status, templateProviderStatuses, `${path}.status`), providerTemplateId: asNullableString(row.providerTemplateId, `${path}.providerTemplateId`), content: asString(row.content, `${path}.content`), fallbackContent: asNullableString(row.fallbackContent, `${path}.fallbackContent`), reason: asNullableString(row.reason, `${path}.reason`), createdAt: asIsoInstant(row.createdAt, `${path}.createdAt`) };
});

function parseAverage(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw new Error("발송 평균 인원 응답이 올바르지 않습니다.");
  return value;
}
