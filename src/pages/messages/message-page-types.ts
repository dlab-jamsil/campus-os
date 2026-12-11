import type { AttendanceNotificationAccess, MessageStatusSummary } from "../../entities/messages/notification-models";
import type { MessageCampaign, MessageTemplate, SendMessageCampaignInput, MessageTemplateInput, UpdateMessageTemplateInput, TemplateBindingInput, ImportAlimtalkInput, MessageBindingEvent, ReconcileMessageInput } from "../../entities/messages/message-models";

export type Choice = { id: string; label: string; meta?: string };
export type StudentChoice = Choice & { instructorNames: string[] };
export type MessagesPageProps = {
  attendance: AttendanceNotificationAccess; summary: MessageStatusSummary | null; summaryError: Error | null; onRefreshSummary: () => void;
  campaigns: MessageCampaign[]; unreadableCampaigns: number; detail: MessageCampaign | null; templates: MessageTemplate[]; selectedId: string | null;
  students: StudentChoice[]; classes: Choice[]; sessions: Choice[]; query?: string; error: Error | null; isLoading: boolean; detailLoading: boolean; isPending: boolean;
  onRetry: () => void; onSelect: (id: string | null) => void; onSend: (input: SendMessageCampaignInput) => Promise<unknown>;
  onRetryDelivery: (input: { campaignId: string; deliveryId: string }) => Promise<unknown>;
  onCreateTemplate: (input: MessageTemplateInput) => Promise<unknown>;
  onUpdateTemplate: (input: UpdateMessageTemplateInput) => Promise<unknown>;
  canManageBindings: boolean;
  onBindTemplate: (input: TemplateBindingInput) => Promise<unknown>;
  onImportTemplate: (input: ImportAlimtalkInput) => Promise<unknown>;
  onLoadBindingEvents: (id: string) => Promise<MessageBindingEvent[]>;
  onReconcile: (input: ReconcileMessageInput) => Promise<unknown>;
  onDeactivateTemplate: (input: { id: string; version: number }) => Promise<unknown>;
};

