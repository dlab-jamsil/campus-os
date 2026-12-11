import { asArray, asBoolean, asEnum, asId, asIsoInstant, asNullableString, asRecord, asString } from "../../shared/api/wire-contract";
import type { AuthenticatedRequester } from "../schedule/api/schedule-repository";
import type { ReportScope } from "./models";
import type { ReportLinkMessage, ReportLinkMessageInput, ReportRecipient } from "./link-message-models";
const path = (s: ReportScope) => `/v1/portal-reports/enrollments/${asId(Number(s.enrollmentId), "enrollmentId")}/semesters/${asId(Number(s.semesterId), "semesterId")}/link-messages`;
export function parseReportRecipient(value: unknown): ReportRecipient {
  const row = asRecord(value);
  return { guardianRelationId: String(asId(row.guardianRelationId, "guardianRelationId")), guardianName: asNullableString(row.guardianName, "guardianName"), guardianRelationship: asNullableString(row.guardianRelationship, "guardianRelationship"), phoneLast4: asNullableString(row.phoneLast4, "phoneLast4"), primary: asBoolean(row.primary, "primary"), receivable: asBoolean(row.receivable, "receivable"), existingLinkUsable: asBoolean(row.existingLinkUsable, "existingLinkUsable") };
}
export function parseReportLinkMessage(value: unknown): ReportLinkMessage {
  const row = asRecord(value);
  return { id: String(asId(row.id, "id")), guardianName: asNullableString(row.guardianName, "guardianName"), guardianRelationship: asNullableString(row.guardianRelationship, "guardianRelationship"), phoneLast4: asNullableString(row.phoneLast4, "phoneLast4"), linkAction: asEnum(row.linkAction, ["EXISTING_LINK", "ISSUED", "REISSUED"] as const, "linkAction"), revokedOtherGuardianLink: asBoolean(row.revokedOtherGuardianLink, "revokedOtherGuardianLink"), status: asEnum(row.status, ["PENDING", "SENDING", "SENT", "FAILED", "UNKNOWN"] as const, "status"), failureReason: asNullableString(row.failureReason, "failureReason"), retryable: asBoolean(row.retryable, "retryable"), createdAt: asIsoInstant(row.createdAt, "createdAt"), channel: asEnum(row.channel, ["SMS", "ALIMTALK"] as const, "channel"), content: asString(row.content, "content"), senderName: asString(row.senderName, "senderName") };
}
export const getReportRecipients = async (r: AuthenticatedRequester, scope: ReportScope) => asArray((await r.request(`${path(scope)}/recipients`)).data, "response").map(parseReportRecipient);
export const getReportMessages = async (r: AuthenticatedRequester, scope: ReportScope) => asArray((await r.request(path(scope))).data, "response").map(parseReportLinkMessage);
export const sendReportMessage = async (r: AuthenticatedRequester, scope: ReportScope, input: ReportLinkMessageInput) => parseReportLinkMessage((await r.request(path(scope), { method: "POST", body: { ...input, guardianRelationId: asId(Number(input.guardianRelationId), "guardianRelationId"), templateId: input.templateId ? asId(Number(input.templateId), "templateId") : null } })).data);
export const retryReportMessage = async (r: AuthenticatedRequester, scope: ReportScope, id: string) => parseReportLinkMessage((await r.request(`${path(scope)}/${asId(Number(id), "messageId")}/retry`, { method: "POST" })).data);
