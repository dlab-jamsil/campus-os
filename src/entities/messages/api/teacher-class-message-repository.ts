import { asArray, asBoolean, asId, asRecord, asString } from "../../../shared/api/wire-contract";
import type { ClassMessageInput, ClassMessageRecipient } from "../teacher-class-message-models";
import { parseMessageCampaign, parseMessageDelivery } from "./message-dto";
import type { MessageRequester } from "./message-repository";

const id = (value: string) => {
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error("수업 문자 식별자가 올바르지 않습니다.");
  return Number(value);
};
const base = (sessionId: string) => `/v1/teacher-class-actions/sessions/${id(sessionId)}`;
const requestKey = (key: string) => {
  if (!key.trim() || key.length > 100) throw new Error("문자 요청 키가 올바르지 않습니다.");
  return encodeURIComponent(key);
};
export const getClassMessageRecipients = async (requester: MessageRequester, sessionId: string): Promise<ClassMessageRecipient[]> => {
  const response = await requester.request(`${base(sessionId)}/recipients`);
  return asArray(response.data, "response").map((value, index) => {
    const path = `response[${index}]`; const row = asRecord(value, path);
    return { studentId: String(asId(row.studentId, `${path}.studentId`)), guardianRelationId: String(asId(row.guardianRelationId, `${path}.guardianRelationId`)), relationship: asString(row.relationship, `${path}.relationship`), receivable: asBoolean(row.receivable, `${path}.receivable`) };
  });
};
export const sendClassMessage = async (requester: MessageRequester, input: ClassMessageInput) => {
  requestKey(input.idempotencyKey);
  if (!input.content.trim() || input.content.length > 2000 || input.recipients.length < 1 || input.recipients.length > 100) throw new Error("문자 내용과 받는 보호자 수를 확인해 주세요.");
  const body = { idempotencyKey: input.idempotencyKey, content: input.content, recipients: input.recipients.map(row => ({ studentId: id(row.studentId), guardianRelationId: id(row.guardianRelationId) })) };
  return parseMessageCampaign((await requester.request(`${base(input.sessionId)}/messages`, { method: "POST", body })).data);
};
export const getClassMessage = async (requester: MessageRequester, input: { sessionId: string; campaignId: string }) => parseMessageCampaign((await requester.request(`${base(input.sessionId)}/messages/${id(input.campaignId)}`)).data);
export const recoverClassMessage = async (requester: MessageRequester, input: { sessionId: string; key: string }) => parseMessageCampaign((await requester.request(`${base(input.sessionId)}/messages/by-idempotency-key/${requestKey(input.key)}`)).data);
export const retryClassMessage = async (requester: MessageRequester, input: { sessionId: string; campaignId: string; deliveryId: string }) => parseMessageDelivery((await requester.request(`${base(input.sessionId)}/messages/${id(input.campaignId)}/deliveries/${id(input.deliveryId)}/retry`, { method: "POST" })).data);
