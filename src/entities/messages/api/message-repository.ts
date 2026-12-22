import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import type { MessageCampaignPage, MessageCancelRejection, SmsConsentChange, MessageTemplateInput, UpdateMessageTemplateInput, ImportAlimtalkInput, TemplateBindingInput, ReconcileMessageInput, SendMessageCampaignInput } from "../message-models";
import { isApiError, ApiError } from "../../../shared/api/api-error";
import { parseMessageBindingEvents, parseSmsConsentChange, parseMessageCampaign, parseMessageCampaignPage, parseMessageDelivery, parseMessageTemplate, parseMessageTemplates } from "./message-dto";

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
  ...(input.studentVariables ? { studentVariables: input.studentVariables } : {}),
  idempotencyKey: input.idempotencyKey, title: input.title.trim(), targetType: input.targetType, templateId: numeric(input.templateId, "템플릿"), content: input.templateId ? null : input.content?.trim() || null, variables: input.variables ?? {}, scheduledAt: input.scheduledAt, classId: numeric(input.classId, "수업"), classSessionId: numeric(input.classSessionId, "수업 회차"), recipients: input.recipients.map((recipient) => ({ studentId: numeric(recipient.studentId, "학생"), guardianRelationId: numeric(recipient.guardianRelationId, "보호자 관계") })),
} })).data);
export async function setMessageDismissal(requester: MessageRequester, input: { deliveryId: string; version: number; dismissed: boolean }) {
  await requester.request(`/v1/messages/deliveries/${numeric(input.deliveryId, "수신자 결과")}/dismissal?version=${input.version}&dismissed=${input.dismissed}`, { method: "PUT" });
}
export const retryMessageDelivery = async (requester: MessageRequester, deliveryId: string) => parseMessageDelivery((await requester.request(`/v1/messages/deliveries/${numeric(deliveryId, "수신자 결과")}/retry`, { method: "POST" })).data);
/** `includeArchived` also returns archived (active=false) templates, active ones first. */
export const getMessageTemplates = async (requester: MessageRequester, signal?: AbortSignal, includeArchived = false) => parseMessageTemplates((await requester.request(`/v1/messages/templates${includeArchived ? "?includeInactive=true" : ""}`, { signal })).data);
export const createMessageTemplate = async (requester: MessageRequester, input: MessageTemplateInput) => parseMessageTemplate((await requester.request("/v1/messages/templates", { method: "POST", body: { ...templateSettings(input), name: input.name.trim(), content: input.content.trim(), channel: input.channel } })).data);
export const updateMessageTemplate = async (requester: MessageRequester, input: UpdateMessageTemplateInput) => parseMessageTemplate((await requester.request(`/v1/messages/templates/${numeric(input.id, "템플릿")}`, { method: "PUT", body: { ...templateSettings(input), name: input.name.trim(), content: input.content.trim(), channel: input.channel, active: input.active, version: input.version } })).data);
/** 보관: hides the template from lists and sending while keeping the row and its history. */
export const archiveMessageTemplate = async (requester: MessageRequester, id: string, version: number) => { await requester.request(`/v1/messages/templates/${numeric(id, "템플릿")}?version=${version}`, { method: "DELETE" }); };
export const restoreMessageTemplate = async (requester: MessageRequester, id: string, version: number) => parseMessageTemplate((await requester.request(`/v1/messages/templates/${numeric(id, "템플릿")}/restore?version=${version}`, { method: "POST" })).data);
/** 삭제: removes the template for good (admin only). A template referenced by any send is refused with DELETE_HISTORY_EXISTS. */
export const deleteMessageTemplate = async (requester: MessageRequester, id: string) => {
  try { await requester.request(`/v1/messages/templates/${numeric(id, "템플릿")}/permanent`, { method: "DELETE" }); }
  catch (cause) {
    if (errorCode(cause) !== "DELETE_HISTORY_EXISTS" || !isApiError(cause)) throw cause;
    // details stay on `cause` only: the shared deletion mapping would otherwise replace this template-specific advice.
    throw new ApiError({ kind: cause.kind, status: cause.status, requestId: cause.requestId, cause, message: "발송 기록이 있어 삭제할 수 없습니다. 보관해 두면 목록과 새 발송에서 숨겨집니다." });
  }
};

const cancelReasons: Record<MessageCancelRejection, string> = {
  MESSAGE_CANCEL_NOT_SCHEDULED: "예약 발송이 아니거나 이미 발송이 시작되어 취소할 수 없습니다. 발송 기록에서 결과를 확인해 주세요.",
  MESSAGE_CANCEL_SCHEDULE_PASSED: "예약 시각이 지나 곧 발송됩니다. 취소할 수 없으니 발송 결과를 확인해 주세요.",
  MESSAGE_CANCEL_DISPATCH_STARTED: "취소하는 사이 일부 수신자에게 발송이 시작되어 아무것도 취소하지 않았습니다. 발송 결과를 확인해 주세요.",
};
const errorCode = (cause: unknown) => isApiError(cause) && cause.details && typeof cause.details === "object" && typeof (cause.details as { code?: unknown }).code === "string" ? (cause.details as { code: string }).code : null;
/** Cancels a scheduled campaign before its send time. Every 409 is explained by its code; server details are never shown. */
export const cancelMessageCampaign = async (requester: MessageRequester, campaignId: string) => {
  try { return parseMessageCampaign((await requester.request(`/v1/messages/${numeric(campaignId, "캠페인")}/cancel`, { method: "POST" })).data); }
  catch (cause) {
    if (!isApiError(cause) || cause.status !== 409) throw cause;
    const code = errorCode(cause);
    const message = code && code in cancelReasons ? cancelReasons[code as MessageCancelRejection] : "예약을 취소할 수 없는 상태입니다. 발송 기록을 새로고침해 확인해 주세요.";
    throw new ApiError({ kind: cause.kind, status: cause.status, requestId: cause.requestId, details: cause.details, cause, message });
  }
};
/** Records a guardian's text message consent. OPTED_OUT keeps the guardian out of every send. */
export const updateSmsConsent = async (requester: MessageRequester, input: SmsConsentChange) => parseSmsConsentChange((await requester.request(`/v1/messages/consents/${numeric(input.guardianRelationId, "보호자 관계")}`, { method: "PUT", body: { status: input.status, ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}) } })).data);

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
