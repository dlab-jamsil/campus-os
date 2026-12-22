import { parseSmsConsentStatus } from "../../guardian/sms-consent";
import { asArray, asBoolean, asEnumOr, asId, asNullableId, asIsoInstant, asNullableIsoInstant, asNullableString, asNonNegativeInteger, asRecord, asString, WireContractError } from "../../../shared/api/wire-contract";
import type { MessageCampaign, MessageCampaignPage, MessageDelivery, MessageTemplate, MessageTemplateProviderBinding, MessageBindingEvent } from "../message-models";

const campaignStatuses = ["DRAFT", "SCHEDULED", "SENDING", "COMPLETED", "PARTIALLY_FAILED", "FAILED", "CANCELED"] as const;
const deliveryStatuses = ["PENDING", "SENDING", "SENT", "FAILED", "UNKNOWN", "CANCELED"] as const;
const targetTypes = ["STUDENT", "CUSTOM", "CLASS", "ABSENT_STUDENTS", "ALL"] as const;
const templateChannels = ["TEXT", "ALIMTALK", "FRIENDTALK", "RCS_TEMPLATE"] as const;
const templateProviderStatuses = ["UNLINKED", "PENDING", "APPROVED", "REJECTED", "SUSPENDED", "UNKNOWN"] as const;
const deliveryChannels = ["SMS", "LMS", "ALIMTALK", "FRIENDTALK", "RCS_TEMPLATE"] as const;
const variableFields = ["STUDENT_NAME", "GUARDIAN_NAME", "SEMESTER_NAME", "CLASS_NAME", "PARENT_CODE", "FEEDBACK_PREVIEW", "REPORT_LINK"] as const;
const nullableIdText = (value: unknown, path: string) => { const id = asNullableId(value ?? null, path); return id === null ? null : String(id); };
// The server adds enum values before this screen learns them. Keep the row and show it as unknown.
const providerStatus = (value: unknown) => asEnumOr(value, templateProviderStatuses, "UNKNOWN");

export const parseMessageDelivery = (value: unknown, path = "response"): MessageDelivery => {
  const row = asRecord(value, path);
  return {
    id: String(asId(row.id, `${path}.id`)), studentId: nullableIdText(row.studentId, `${path}.studentId`), studentName: asNullableString(row.studentName ?? null, `${path}.studentName`),
    guardianRelationId: nullableIdText(row.guardianRelationId, `${path}.guardianRelationId`), guardianId: nullableIdText(row.guardianId, `${path}.guardianId`), guardianName: asNullableString(row.guardianName ?? null, `${path}.guardianName`), guardianRelationship: asNullableString(row.guardianRelationship ?? null, `${path}.guardianRelationship`),
    channel: asEnumOr(row.channel, deliveryChannels, undefined),
    providerReferenceKey: asNullableString(row.providerReferenceKey ?? null, `${path}.providerReferenceKey`),
    fallbackOfDeliveryId: row.fallbackOfDeliveryId == null ? null : String(asId(row.fallbackOfDeliveryId, `${path}.fallbackOfDeliveryId`)),
    fallbackDeliveryId: row.fallbackDeliveryId == null ? null : String(asId(row.fallbackDeliveryId, `${path}.fallbackDeliveryId`)),
    providerResendAllowed: asBoolean(row.providerResendAllowed ?? false, `${path}.providerResendAllowed`),
    maskedPhone: asString(row.maskedPhone, `${path}.maskedPhone`), content: asString(row.content, `${path}.content`), status: asEnumOr(row.status, deliveryStatuses, "UNRECOGNIZED"),
    dismissed: row.dismissed === undefined ? false : asBoolean(row.dismissed, `${path}.dismissed`),
    failureReason: asNullableString(row.failureReason ?? null, `${path}.failureReason`), attemptCount: asNonNegativeInteger(row.attemptCount, `${path}.attemptCount`), retryable: asBoolean(row.retryable, `${path}.retryable`), sentAt: asNullableIsoInstant(row.sentAt ?? null, `${path}.sentAt`), version: asNonNegativeInteger(row.version, `${path}.version`),
  };
};
export const parseMessageCampaign = (value: unknown, path = "response"): MessageCampaign => {
  const row = asRecord(value, path);
  return {
    id: String(asId(row.id, `${path}.id`)), idempotencyKey: asString(row.idempotencyKey, `${path}.idempotencyKey`), title: asString(row.title, `${path}.title`), targetType: asEnumOr(row.targetType, targetTypes, "UNRECOGNIZED"), templateName: asNullableString(row.templateName ?? null, `${path}.templateName`), content: asString(row.content, `${path}.content`), status: asEnumOr(row.status, campaignStatuses, "UNRECOGNIZED"),
    unusualRecipientCount: row.unusualRecipientCount === undefined ? undefined : asBoolean(row.unusualRecipientCount, `${path}.unusualRecipientCount`),
    recipientCountAverage: row.recipientCountAverage == null ? null : parseAverage(row.recipientCountAverage),
    recipientCountSampleSize: row.recipientCountSampleSize === undefined ? undefined : asNonNegativeInteger(row.recipientCountSampleSize, `${path}.recipientCountSampleSize`),
    recipientCount: asNonNegativeInteger(row.recipientCount, `${path}.recipientCount`), sentCount: asNonNegativeInteger(row.sentCount, `${path}.sentCount`), sentAt: asNullableIsoInstant(row.sentAt ?? null, `${path}.sentAt`), scheduledAt: asNullableIsoInstant(row.scheduledAt ?? null, `${path}.scheduledAt`), canceledAt: asNullableIsoInstant(row.canceledAt ?? null, `${path}.canceledAt`), createdAt: asIsoInstant(row.createdAt, `${path}.createdAt`), version: asNonNegativeInteger(row.version, `${path}.version`), recipients: asArray(row.recipients, `${path}.recipients`).map((item, index) => parseMessageDelivery(item, `${path}.recipients[${index}]`)),
  };
};
export const parseMessageCampaignPage = (value: unknown): MessageCampaignPage => {
  const row = asRecord(value);
  // One unreadable historical campaign must not hide every other campaign.
  const items: MessageCampaign[] = []; let unreadable = 0;
  asArray(row.content, "response.content").forEach((item, index) => {
    try { items.push(parseMessageCampaign(item, `response.content[${index}]`)); }
    catch (cause) { if (!(cause instanceof WireContractError)) throw cause; unreadable += 1; }
  });
  return { items, unreadable, page: asNonNegativeInteger(row.page, "response.page"), size: asNonNegativeInteger(row.size, "response.size"), totalElements: asNonNegativeInteger(row.totalElements, "response.totalElements"), totalPages: asNonNegativeInteger(row.totalPages, "response.totalPages") };
};
const parseProviderBinding = (value: unknown, path: string): MessageTemplateProviderBinding | null => {
  if (value == null) return null;
  const row = asRecord(value, path);
  return {
    id: String(asId(row.id, `${path}.id`)),
    provider: asEnumOr(row.provider, ["PPURIO"] as const, "UNRECOGNIZED"),
    channel: asEnumOr(row.channel, templateChannels, "UNRECOGNIZED"),
    providerTemplateId: asNullableString(row.providerTemplateId ?? null, `${path}.providerTemplateId`),
    status: providerStatus(row.status),
    revision: asNonNegativeInteger(row.revision ?? 1, `${path}.revision`),
    statusReason: asNullableString(row.statusReason ?? null, `${path}.statusReason`),
    statusChangedAt: asNullableIsoInstant(row.statusChangedAt ?? null, `${path}.statusChangedAt`),
    approvedContent: asNullableString(row.approvedContent ?? null, `${path}.approvedContent`),
    approvedFallbackContent: asNullableString(row.approvedFallbackContent ?? null, `${path}.approvedFallbackContent`),
    providerRevision: asNullableString(row.providerRevision ?? null, `${path}.providerRevision`),
    lastSyncedAt: asNullableIsoInstant(row.lastSyncedAt ?? null, `${path}.lastSyncedAt`),
    failureCode: asNullableString(row.failureCode ?? null, `${path}.failureCode`),
    version: asNonNegativeInteger(row.version, `${path}.version`),
  };
};
export const parseMessageTemplate = (value: unknown, path = "response"): MessageTemplate => {
  const row = asRecord(value, path);
  return {
    id: String(asId(row.id, `${path}.id`)), code: asString(row.code, `${path}.code`), name: asString(row.name, `${path}.name`), content: asString(row.content, `${path}.content`),
    channel: asEnumOr(row.channel, templateChannels, "UNRECOGNIZED"), providerBinding: parseProviderBinding(row.providerBinding, `${path}.providerBinding`),
    fallbackContent: asNullableString(row.fallbackContent ?? null, `${path}.fallbackContent`),
    // SMS_FIRST and any later policy fall back to text only, which never sends an unapproved alimtalk.
    defaultChannelPolicy: row.defaultChannelPolicy == null ? (row.channel === "ALIMTALK" ? "ALIMTALK_FIRST" : "SMS_ONLY") : asEnumOr(row.defaultChannelPolicy, ["ALIMTALK_FIRST", "ALIMTALK_ONLY", "SMS_ONLY"] as const, "SMS_ONLY"),
    // An unknown purpose is treated as advertising so it is kept out of alimtalk and automatic notices.
    purpose: row.purpose == null ? "INFORMATIONAL" : asEnumOr(row.purpose, ["INFORMATIONAL", "ADVERTISING"] as const, "ADVERTISING"),
    // An unknown field stays an ordinary variable that the sender fills in.
    variableBindings: Object.fromEntries(Object.entries(asRecord(row.variableBindings ?? {}, `${path}.variableBindings`)).flatMap(([key, value]) => { const field = asEnumOr(value, variableFields, null); return field ? [[key, field]] : []; })),
    variables: row.variables == null ? undefined : asArray(row.variables, `${path}.variables`).map((item, index) => asString(item, `${path}.variables[${index}]`)),
    alimtalkSendable: asBoolean(row.alimtalkSendable ?? false, `${path}.alimtalkSendable`),
    active: asBoolean(row.active, `${path}.active`), version: asNonNegativeInteger(row.version, `${path}.version`),
  };
};
export const parseMessageTemplates = (value: unknown) => asArray(value, "response").map((item, index) => parseMessageTemplate(item, `response[${index}]`));

export const parseMessageBindingEvents = (value: unknown): MessageBindingEvent[] => asArray(value, "response").map((item, index) => {
  const path = `response[${index}]`; const row = asRecord(item, path);
  return { id: String(asId(row.id, `${path}.id`)), revision: asNonNegativeInteger(row.revision, `${path}.revision`), action: asString(row.action, `${path}.action`), status: providerStatus(row.status), providerTemplateId: asNullableString(row.providerTemplateId ?? null, `${path}.providerTemplateId`), content: asString(row.content, `${path}.content`), fallbackContent: asNullableString(row.fallbackContent ?? null, `${path}.fallbackContent`), reason: asNullableString(row.reason ?? null, `${path}.reason`), createdAt: asIsoInstant(row.createdAt, `${path}.createdAt`) };
});

function parseAverage(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw new Error("발송 평균 인원 응답이 올바르지 않습니다.");
  return value;
}

export const parseSmsConsentChange = (value: unknown) => {
  const row = asRecord(value, "response");
  return { guardianRelationId: String(asId(row.guardianRelationId, "response.guardianRelationId")), status: parseSmsConsentStatus(row.status) };
};
