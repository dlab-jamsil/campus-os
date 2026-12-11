import type { MessageChannelPolicy, MessageTemplate } from "../messages/message-models";
import type { ReportScope } from "./models";
export type ReportRecipient = { guardianRelationId: string; guardianName: string | null; guardianRelationship: string | null; phoneLast4: string | null; primary: boolean; receivable: boolean; existingLinkUsable: boolean };
export type ReportLinkMessage = { id: string; guardianName: string | null; guardianRelationship: string | null; phoneLast4: string | null; linkAction: "EXISTING_LINK" | "ISSUED" | "REISSUED"; revokedOtherGuardianLink: boolean; status: "PENDING" | "SENDING" | "SENT" | "FAILED" | "UNKNOWN"; failureReason: string | null; retryable: boolean; createdAt: string; channel: "SMS" | "ALIMTALK"; content: string; senderName: string };
export type ReportLinkMessageInput = { idempotencyKey: string; guardianRelationId: string; reissueLink: boolean; linkExpiresAt: string | null; templateId: string | null; channelPolicy: MessageChannelPolicy };
export type ReportMessageAccess = {
  recipients: (scope: ReportScope) => Promise<ReportRecipient[]>;
  history: (scope: ReportScope) => Promise<ReportLinkMessage[]>;
  send: (scope: ReportScope, input: ReportLinkMessageInput) => Promise<ReportLinkMessage>;
  retry: (scope: ReportScope, id: string) => Promise<ReportLinkMessage>;
  templates: () => Promise<MessageTemplate[]>;
};
