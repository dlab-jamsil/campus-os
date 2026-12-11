import type { MessageCampaign, MessageDelivery } from "./message-models";

export type ClassMessageRecipient = { studentId: string; guardianRelationId: string; relationship: string; receivable: boolean };
export type ClassMessageInput = { sessionId: string; idempotencyKey: string; content: string; recipients: Array<Pick<ClassMessageRecipient, "studentId" | "guardianRelationId">> };
export type ClassMessageCommands = {
  loadRecipients: (sessionId: string) => Promise<ClassMessageRecipient[]>;
  send: (input: ClassMessageInput) => Promise<MessageCampaign>;
  load: (input: { sessionId: string; campaignId: string }) => Promise<MessageCampaign>;
  recover: (input: { sessionId: string; key: string }) => Promise<MessageCampaign>;
  retry: (input: { sessionId: string; campaignId: string; deliveryId: string }) => Promise<MessageDelivery>;
};
