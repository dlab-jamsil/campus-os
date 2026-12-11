export type MessageDeliveryStatus = "PENDING" | "SENDING" | "SENT" | "FAILED" | "UNKNOWN";
export type MessageCampaignStatus = "DRAFT" | "SCHEDULED" | "SENDING" | "COMPLETED" | "PARTIALLY_FAILED" | "FAILED";
export type MessageTargetType = "STUDENT" | "CUSTOM" | "CLASS" | "ABSENT_STUDENTS" | "ALL";
export type MessageTemplateChannel = "TEXT" | "ALIMTALK" | "FRIENDTALK" | "RCS_TEMPLATE";
export type MessageTemplateProviderStatus = "UNLINKED" | "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED" | "UNKNOWN";

export type MessageChannelPolicy = "ALIMTALK_FIRST" | "ALIMTALK_ONLY" | "SMS_ONLY";
export type MessageDelivery = {
  channel?: "SMS" | "LMS" | "ALIMTALK" | "FRIENDTALK" | "RCS_TEMPLATE";
  providerReferenceKey?: string | null;
  fallbackOfDeliveryId?: string | null;
  fallbackDeliveryId?: string | null;
  providerResendAllowed?: boolean;
  id: string;
  studentId: string;
  studentName: string;
  guardianRelationId: string;
  guardianId: string;
  guardianName: string | null;
  guardianRelationship: string | null;
  maskedPhone: string;
  content: string;
  status: MessageDeliveryStatus;
  failureReason: string | null;
  attemptCount: number;
  retryable: boolean;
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
  targetType: MessageTargetType;
  templateName: string | null;
  content: string;
  status: MessageCampaignStatus;
  recipientCount: number;
  sentCount: number;
  sentAt: string | null;
  scheduledAt: string | null;
  createdAt: string;
  version: number;
  recipients: MessageDelivery[];
};

export type MessageCampaignPage = { items: MessageCampaign[]; page: number; size: number; totalElements: number; totalPages: number };
export type MessageTemplateProviderBinding = {
  id: string;
  provider: "PPURIO";
  channel: MessageTemplateChannel;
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
export type MessageVariableField = "STUDENT_NAME" | "GUARDIAN_NAME" | "SEMESTER_NAME" | "CLASS_NAME";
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
  channel: MessageTemplateChannel;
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
  content: string | null;
  scheduledAt: string | null;
  classId: string | null;
  classSessionId: string | null;
  recipients: MessageRecipientInput[];
};

export type MessageTemplateInput = { variableBindings?: Record<string, MessageVariableField>; name: string; content: string; channel: MessageTemplateChannel; fallbackContent?: string; defaultChannelPolicy?: MessageChannelPolicy; purpose?: "INFORMATIONAL" };
export type UpdateMessageTemplateInput = MessageTemplateInput & { id: string; active: boolean; version: number };
export type ImportAlimtalkInput = { name: string; content: string; fallbackContent: string; providerTemplateId: string; defaultChannelPolicy: MessageChannelPolicy };
export type TemplateBindingInput = { id: string; version: number } & (
  { action: "review-request" | "revisions" } |
  { action: "status"; status: "APPROVED" | "REJECTED" | "SUSPENDED"; providerTemplateId?: string; reason?: string }
);
export type MessageBindingEvent = { id: string; revision: number; action: string; status: MessageTemplateProviderStatus; providerTemplateId: string | null; content: string; fallbackContent: string | null; reason: string | null; createdAt: string };
export type ReconcileMessageInput = { campaignId: string; deliveryId: string; result: "ACCEPTED" | "FAILED"; providerMessageKey?: string; note: string };
