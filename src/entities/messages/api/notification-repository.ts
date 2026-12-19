import { asArray, asBoolean, asEnum, asEnumOr, asId, asNonNegativeInteger, asRecord, asString } from "../../../shared/api/wire-contract";
import { attendanceKinds, attendanceTemplateStates, type AttendanceNotificationSettings, type MessageStatusSummary } from "../notification-models";
import type { MessageRequester } from "./message-repository";
const path = "/v1/campus/settings/attendance-notifications";
export function parseAttendanceNotifications(value: unknown): AttendanceNotificationSettings {
  const row = asRecord(value);
  return { version: asNonNegativeInteger(row.version, "version"), enabled: asBoolean(row.enabled, "enabled"), startsAt: asString(row.startsAt, "startsAt"), endsAt: asString(row.endsAt, "endsAt"), absenceAfterMinutes: asNonNegativeInteger(row.absenceAfterMinutes, "absenceAfterMinutes"), templates: asArray(row.templates, "templates").map(value => {
    const item = asRecord(value);
    return { kind: asEnum(item.kind, attendanceKinds, "kind"), templateId: item.templateId == null ? null : String(asId(item.templateId, "templateId")), supported: asBoolean(item.supported, "supported"), state: asEnumOr(item.state, attendanceTemplateStates, "UNRECOGNIZED") };
  }) };
}
export const getAttendanceNotifications = async (r: MessageRequester, signal?: AbortSignal) => parseAttendanceNotifications((await r.request(path, { signal })).data);
export const saveAttendanceNotifications = async (r: MessageRequester, input: AttendanceNotificationSettings) => parseAttendanceNotifications((await r.request(path, { method: "PUT", body: { ...input, templates: Object.fromEntries(input.templates.filter(item => item.templateId !== null).map(item => [item.kind, asId(Number(item.templateId), "templateId")])) } })).data);
export async function getMessageStatusSummary(r: MessageRequester, signal?: AbortSignal): Promise<MessageStatusSummary> {
  const row = asRecord((await r.request("/v1/messages/status-summary", { signal })).data);
  return { needsConfirmationCount: asNonNegativeInteger(row.needsConfirmationCount, "needsConfirmationCount"), failedCount: asNonNegativeInteger(row.failedCount, "failedCount"), scheduledCount: row.scheduledCount == null ? null : asNonNegativeInteger(row.scheduledCount, "scheduledCount"), canceledCount: row.canceledCount == null ? null : asNonNegativeInteger(row.canceledCount, "canceledCount"), practiceMode: asBoolean(row.practiceMode, "practiceMode"), smsStub: asBoolean(row.smsStub, "smsStub"), alimtalkStub: asBoolean(row.alimtalkStub, "alimtalkStub"), senderNumberConfigured: asBoolean(row.senderNumberConfigured, "senderNumberConfigured"), kakaoChannelConfigured: asBoolean(row.kakaoChannelConfigured, "kakaoChannelConfigured") };
}
