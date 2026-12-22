import type { SmsConsentStatus } from "../guardian/sms-consent";
/** Server values this screen does not know yet. They are shown as "알 수 없음" without actions. */
export type UnrecognizedValue = "UNRECOGNIZED";
export type MessageDeliveryStatus = "PENDING" | "SENDING" | "SENT" | "FAILED" | "UNKNOWN" | "CANCELED" | UnrecognizedValue;
export type MessageCampaignStatus = "DRAFT" | "SCHEDULED" | "SENDING" | "COMPLETED" | "PARTIALLY_FAILED" | "FAILED" | "CANCELED" | UnrecognizedValue;
export type MessageTargetType = "STUDENT" | "CUSTOM" | "CLASS" | "ABSENT_STUDENTS" | "ALL";
export type MessageTemplateChannel = "TEXT" | "ALIMTALK" | "FRIENDTALK" | "RCS_TEMPLATE";
export type MessageTemplateChannelValue = MessageTemplateChannel | UnrecognizedValue;
export type MessageTemplateProviderStatus = "UNLINKED" | "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED" | "UNKNOWN";

export type MessageChannelPolicy = "ALIMTALK_FIRST" | "ALIMTALK_ONLY" | "SMS_ONLY";
export type MessageDelivery = {
  channel?: "SMS" | "LMS" | "ALIMTALK" | "FRIENDTALK" | "RCS_TEMPLATE";
  providerReferenceKey?: string | null;
  fallbackOfDeliveryId?: string | null;
  fallbackDeliveryId?: string | null;
  providerResendAllowed?: boolean;
  id: string;
  /** Null when the student was deleted. Semester-feedback and legacy deliveries also have no relation or name snapshot. */
  studentId: string | null;
  studentName: string | null;
  guardianRelationId: string | null;
  guardianId: string | null;
  guardianName: string | null;
  guardianRelationship: string | null;
  maskedPhone: string;
  content: string;
  status: MessageDeliveryStatus;
  failureReason: string | null;
  attemptCount: number;
  retryable: boolean;
  dismissed?: boolean;
  sentAt: string | null;
  version: number;
};

export type MessageCampaign = {
  unusualRecipientCount?: boolean;
  recipientCountAverage?: number | null;
  recipientCountSampleSize?: number;
  id: string;
  idempotencyKey: string;
  title: string;
  targetType: MessageTargetType | UnrecognizedValue;
  templateName: string | null;
  content: string;
  status: MessageCampaignStatus;
  recipientCount: number;
  sentCount: number;
  sentAt: string | null;
  scheduledAt: string | null;
  /** Set only when status is CANCELED. */
  canceledAt: string | null;
  createdAt: string;
  version: number;
  recipients: MessageDelivery[];
};

/** `unreadable` counts campaigns whose required fields could not be read; the rest still render. */
export type MessageCampaignPage = { items: MessageCampaign[]; unreadable: number; page: number; size: number; totalElements: number; totalPages: number };
export type MessageTemplateProviderBinding = {
  id: string;
  provider: "PPURIO" | UnrecognizedValue;
  channel: MessageTemplateChannelValue;
  providerTemplateId: string | null;
  status: MessageTemplateProviderStatus;
  revision?: number;
  statusReason?: string | null;
  statusChangedAt?: string | null;
  approvedContent?: string | null;
  approvedFallbackContent?: string | null;
  providerRevision: string | null;
  lastSyncedAt: string | null;
  failureCode: string | null;
  version: number;
};
export type MessageVariableField = "STUDENT_NAME" | "GUARDIAN_NAME" | "SEMESTER_NAME" | "CLASS_NAME" | "PARENT_CODE" | "FEEDBACK_PREVIEW" | "REPORT_LINK";
export type MessageTemplate = {
  variableBindings?: Record<string, MessageVariableField>;
  fallbackContent?: string | null;
  defaultChannelPolicy?: MessageChannelPolicy;
  purpose?: "INFORMATIONAL" | "ADVERTISING";
  variables?: string[];
  alimtalkSendable?: boolean;
  id: string;
  code: string;
  name: string;
  content: string;
  channel: MessageTemplateChannelValue;
  providerBinding: MessageTemplateProviderBinding | null;
  active: boolean;
  version: number;
};
export type MessageRecipientInput = { studentId: string; guardianRelationId?: string | null };
export type SendMessageCampaignInput = {
  channelPolicy?: MessageChannelPolicy;
  fallbackContent?: string | null;
  purpose?: "INFORMATIONAL";
  idempotencyKey: string;
  title: string;
  targetType: MessageTargetType;
  templateId: string | null;
  variables?: Record<string, string>;
  studentVariables?: Record<string, Record<string, string>>;
  content: string | null;
  scheduledAt: string | null;
  classId: string | null;
  classSessionId: string | null;
  recipients: MessageRecipientInput[];
};

export type MessageTemplateInput = { variableBindings?: Record<string, MessageVariableField>; name: string; content: string; channel: MessageTemplateChannel; fallbackContent?: string; defaultChannelPolicy?: MessageChannelPolicy; purpose?: "INFORMATIONAL" };
export type UpdateMessageTemplateInput = MessageTemplateInput & { id: string; active: boolean; version: number };
export type ImportAlimtalkInput = { variableBindings?: Record<string, MessageVariableField>; name: string; content: string; fallbackContent?: string; providerTemplateId: string; defaultChannelPolicy: MessageChannelPolicy };
export type TemplateBindingInput = { id: string; version: number } & (
  { action: "review-request" | "revisions" } |
  { action: "status"; status: "APPROVED" | "REJECTED" | "SUSPENDED"; providerTemplateId?: string; reason?: string }
);
export type MessageBindingEvent = { id: string; revision: number; action: string; status: MessageTemplateProviderStatus; providerTemplateId: string | null; content: string; fallbackContent: string | null; reason: string | null; createdAt: string };
export type ReconcileMessageInput = { campaignId: string; deliveryId: string; result: "ACCEPTED" | "FAILED"; providerMessageKey?: string; note: string };
export type MessageCancelRejection = "MESSAGE_CANCEL_NOT_SCHEDULED" | "MESSAGE_CANCEL_SCHEDULE_PASSED" | "MESSAGE_CANCEL_DISPATCH_STARTED";
/** A campaign can be canceled only while it is scheduled and its send time is still ahead. */
export const isCancelableCampaign = (campaign: Pick<MessageCampaign, "status" | "scheduledAt">, now = Date.now()) =>
  campaign.status === "SCHEDULED" && campaign.scheduledAt !== null && new Date(campaign.scheduledAt).getTime() > now;
export type SmsConsentChange = { guardianRelationId: string; status: SmsConsentStatus; reason?: string };
