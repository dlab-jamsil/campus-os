import type { AttendanceNotificationAccess, MessageStatusSummary } from "../../entities/messages/notification-models";
import type { AiAssistAccess } from "../../entities/ai-assist/models";
import type { LoadGuardians } from "./useGuardianRecipientPlan";
import type { MessageTargetStudent } from "../../entities/messages/message-target-filter";
import type { MessageCampaign, MessageTemplate, SendMessageCampaignInput, MessageTemplateInput, UpdateMessageTemplateInput, TemplateBindingInput, ImportAlimtalkInput, MessageBindingEvent, ReconcileMessageInput } from "../../entities/messages/message-models";

export type Choice = { id: string; label: string; meta?: string };
export type MessagesPageProps = {
  attendance: AttendanceNotificationAccess; summary: MessageStatusSummary | null; summaryError: Error | null; onRefreshSummary: () => void;
  campaigns: MessageCampaign[]; unreadableCampaigns: number; totalCampaigns: number; hasOlderCampaigns: boolean; olderCampaignsLoading: boolean; onLoadOlderCampaigns: () => Promise<unknown>; detail: MessageCampaign | null; templates: MessageTemplate[]; selectedId: string | null;
  students: MessageTargetStudent[]; studentsLoading: boolean; studentsError: Error | null; onRetryStudents: () => void; onLoadGuardians: LoadGuardians; classes: Choice[]; sessions: Choice[]; query?: string; error: Error | null; isLoading: boolean; detailLoading: boolean; isPending: boolean;
  onRetry: () => void; onSelect: (id: string | null) => void; onSend: (input: SendMessageCampaignInput) => Promise<unknown>;
  onSetDismissed: (input: { deliveryId: string; version: number; dismissed: boolean }) => Promise<unknown>;
  onRetryDelivery: (input: { campaignId: string; deliveryId: string }) => Promise<unknown>;
  onCreateTemplate: (input: MessageTemplateInput) => Promise<unknown>;
  onUpdateTemplate: (input: UpdateMessageTemplateInput) => Promise<unknown>;
  canManageBindings: boolean;
  onBindTemplate: (input: TemplateBindingInput) => Promise<unknown>;
  onImportTemplate: (input: ImportAlimtalkInput) => Promise<unknown>;
  onLoadBindingEvents: (id: string) => Promise<MessageBindingEvent[]>;
  onReconcile: (input: ReconcileMessageInput) => Promise<unknown>;
  onCancelCampaign: (input: { campaignId: string }) => Promise<unknown>;
  /** 보관: hide from lists and sending, keep history. */
  onArchiveTemplate: (input: { id: string; version: number }) => Promise<unknown>;
  onRestoreTemplate: (input: { id: string; version: number }) => Promise<unknown>;
  /** 삭제: remove for good. Admin only (`canManageBindings`). */
  onDeleteTemplate: (input: { id: string }) => Promise<unknown>;
  /** Whether this account may open 재원생 목록, so failed recipients can link to the guardian. */
  canOpenStudents: boolean;
  /** 작성 도우미. 상태를 읽지 못했거나 쓸 수 없으면 화면에서 숨긴다. */
  assist?: AiAssistAccess | null;
};

