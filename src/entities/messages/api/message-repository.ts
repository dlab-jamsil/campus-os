import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import type { MessageCampaignPage, MessageTemplateInput, UpdateMessageTemplateInput, ImportAlimtalkInput, TemplateBindingInput, ReconcileMessageInput, SendMessageCampaignInput } from "../message-models";
import { parseMessageBindingEvents, parseMessageCampaign, parseMessageCampaignPage, parseMessageDelivery, parseMessageTemplate, parseMessageTemplates } from "./message-dto";

export type MessageRequester = { request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> };
const numeric = (value: string | null | undefined, label: string) => { if (!value) return null; const id = Number(value); if (!Number.isSafeInteger(id) || id <= 0) throw new Error(`${label} 식별자가 올바르지 않습니다.`); return id; };
export const getMessageCampaigns = async (requester: MessageRequester, page = 0, signal?: AbortSignal) => parseMessageCampaignPage((await requester.request(`/v1/messages?page=${page}&size=20`, { signal })).data);
/** Reads `count` consecutive pages starting at `startPage`; `page` is the last page read so the caller can continue from `page + 1`. */
export const getMessageCampaignPages = async (requester: MessageRequester, startPage: number, count: number, signal?: AbortSignal): Promise<MessageCampaignPage> => {
  const pages = [await getMessageCampaigns(requester, startPage, signal)];
  for (let page = startPage + 1; page < startPage + count && page < pages[0].totalPages; page += 1) pages.push(await getMessageCampaigns(requester, page, signal));
  const last = pages[pages.length - 1];
  return { ...last, items: pages.flatMap((item) => item.items), unreadable: pages.reduce((sum, item) => sum + item.unreadable, 0) };
};
/** Newest campaigns first: only the most recent page is read up front, older pages load on request. */
export const RECENT_MESSAGE_PAGE_COUNT = 1;
export const getRecentMessageCampaigns = (requester: MessageRequester, signal?: AbortSignal, count = RECENT_MESSAGE_PAGE_COUNT) => getMessageCampaignPages(requester, 0, count, signal);
export const getMessageCampaign = async (requester: MessageRequester, campaignId: string, signal?: AbortSignal) => parseMessageCampaign((await requester.request(`/v1/messages/${numeric(campaignId, "캠페인")}`, { signal })).data);
export const sendMessageCampaign = async (requester: MessageRequester, input: SendMessageCampaignInput) => parseMessageCampaign((await requester.request("/v1/messages/bulk", { method: "POST", body: {
  ...(input.channelPolicy ? { channelPolicy: input.channelPolicy } : {}), ...(input.fallbackContent !== undefined ? { fallbackContent: input.fallbackContent } : {}), ...(input.purpose ? { purpose: input.purpose } : {}),
  idempotencyKey: input.idempotencyKey, title: input.title.trim(), targetType: input.targetType, templateId: numeric(input.templateId, "템플릿"), content: input.templateId ? null : input.content?.trim() || null, variables: input.variables ?? {}, scheduledAt: input.scheduledAt, classId: numeric(input.classId, "수업"), classSessionId: numeric(input.classSessionId, "수업 회차"), recipients: input.recipients.map((recipient) => ({ studentId: numeric(recipient.studentId, "학생"), guardianRelationId: numeric(recipient.guardianRelationId, "보호자 관계") })),
} })).data);
export const retryMessageDelivery = async (requester: MessageRequester, deliveryId: string) => parseMessageDelivery((await requester.request(`/v1/messages/deliveries/${numeric(deliveryId, "수신자 결과")}/retry`, { method: "POST" })).data);
export const getMessageTemplates = async (requester: MessageRequester, signal?: AbortSignal) => parseMessageTemplates((await requester.request("/v1/messages/templates", { signal })).data);
export const createMessageTemplate = async (requester: MessageRequester, input: MessageTemplateInput) => parseMessageTemplate((await requester.request("/v1/messages/templates", { method: "POST", body: { ...templateSettings(input), name: input.name.trim(), content: input.content.trim(), channel: input.channel } })).data);
export const updateMessageTemplate = async (requester: MessageRequester, input: UpdateMessageTemplateInput) => parseMessageTemplate((await requester.request(`/v1/messages/templates/${numeric(input.id, "템플릿")}`, { method: "PUT", body: { ...templateSettings(input), name: input.name.trim(), content: input.content.trim(), channel: input.channel, active: input.active, version: input.version } })).data);
export const deactivateMessageTemplate = async (requester: MessageRequester, id: string, version: number) => { await requester.request(`/v1/messages/templates/${numeric(id, "템플릿")}?version=${version}`, { method: "DELETE" }); };

function templateSettings(input: MessageTemplateInput) {
  return { ...(input.variableBindings !== undefined ? { variableBindings: input.variableBindings } : {}), ...(input.fallbackContent !== undefined ? { fallbackContent: input.fallbackContent.trim() } : {}), ...(input.defaultChannelPolicy ? { defaultChannelPolicy: input.defaultChannelPolicy } : {}), ...(input.purpose ? { purpose: input.purpose } : {}) };
}
export const changeTemplateBinding = async (requester: MessageRequester, input: TemplateBindingInput) => {
  const { id, action, ...body } = input;
  return parseMessageTemplate((await requester.request(`/v1/messages/templates/${numeric(id, "템플릿")}/provider-binding/${action}`, { method: "POST", body })).data);
};
export const importAlimtalkTemplate = async (requester: MessageRequester, input: ImportAlimtalkInput) => parseMessageTemplate((await requester.request("/v1/messages/templates/alimtalk-imports", { method: "POST", body: input })).data);
export const getTemplateBindingEvents = async (requester: MessageRequester, id: string) => parseMessageBindingEvents((await requester.request(`/v1/messages/templates/${numeric(id, "템플릿")}/provider-binding/events`)).data);
export const reconcileMessageDelivery = async (requester: MessageRequester, input: ReconcileMessageInput) => {
  const { deliveryId, result, note, providerMessageKey } = input;
  return parseMessageDelivery((await requester.request(`/v1/messages/deliveries/${numeric(deliveryId, "수신자 결과")}/reconciliation`, { method: "POST", body: { result, note: note.trim(), ...(providerMessageKey?.trim() ? { providerMessageKey: providerMessageKey.trim() } : {}) } })).data);
};
