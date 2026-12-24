import { expect, test } from "@playwright/test";
import { getMessageStatusSummary, parseAttendanceNotifications, saveAttendanceNotifications } from "../../src/entities/messages/api/notification-repository";
import { getReportMessages, getReportRecipients, sendReportMessage, retryReportMessage } from "../../src/entities/portal-report/link-message-api";
import { parseMessageCampaign, parseMessageTemplate } from "../../src/entities/messages/api/message-dto";
import type { MessageRequester } from "../../src/entities/messages/api/message-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";
const settings = { version: 4, enabled: true, startsAt: "08:00:00", endsAt: "21:00:00", absenceAfterMinutes: 20, templates: ["ARRIVAL", "ABSENCE", "LATE", "DEPARTURE"].map(kind => ({ kind, templateId: kind === "ARRIVAL" ? 12 : null, supported: kind !== "DEPARTURE", state: kind === "ARRIVAL" ? "READY" : "NOT_CONNECTED" })) };
function mock(data: unknown) {
  const calls: { path: string; body?: unknown; method?: string }[] = [];
  const requester: MessageRequester = { async request<T>(path, options): Promise<ApiResponse<T>> { calls.push({ path, body: options?.body, method: options?.method }); return { data: data as T, status: 200, requestId: "mock", headers: new Headers() }; } };
  return { calls, requester };
}
test("출석 설정 full replacement는 서버 version과 종류별 numeric ID를 보존한다", async () => {
  const { calls, requester } = mock(settings);
  const parsed = parseAttendanceNotifications(settings);
  expect(parsed.templates[0].templateId).toBe("12");
  await saveAttendanceNotifications(requester, parsed);
  expect(calls).toEqual([{ path: "/v1/campus/settings/attendance-notifications", method: "PUT", body: { ...settings, templates: { ARRIVAL: 12 } } }]);
});
test("상태 집계는 잘못된 숫자와 boolean을 0 또는 false로 바꾸지 않는다", async () => {
  const summary = { needsConfirmationCount: 5, failedCount: 9, practiceMode: false, smsStub: false, alimtalkStub: false, senderNumberConfigured: true, kakaoChannelConfigured: true };
  await expect(getMessageStatusSummary(mock(summary).requester)).resolves.toEqual({ ...summary, scheduledCount: null, canceledCount: null });
  await expect(getMessageStatusSummary(mock({ ...summary, scheduledCount: 2, canceledCount: 1 }).requester)).resolves.toMatchObject({ scheduledCount: 2, canceledCount: 1 });
  await expect(getMessageStatusSummary(mock({ ...summary, scheduledCount: -1 }).requester)).rejects.toThrow();
  await expect(getMessageStatusSummary(mock({ ...summary, failedCount: -1 }).requester)).rejects.toThrow();
  await expect(getMessageStatusSummary(mock({ ...summary, practiceMode: "false" }).requester)).rejects.toThrow();
});
const scope = { enrollmentId: "51", semesterId: "101", studentId: "4", phase: "BEGINNING" as const };
const result = { id: 71, guardianName: null, guardianRelationship: null, phoneLast4: null, linkAction: "ISSUED", revokedOtherGuardianLink: true, status: "UNKNOWN", failureReason: null, retryable: false, createdAt: "2026-12-10T00:00:00Z", channel: "ALIMTALK", content: "안내", senderName: "관리자" };
test("리포트 보내기는 scope와 멱등 키, 보호자·템플릿 numeric ID만 보낸다", async () => {
  const { calls, requester } = mock(result);
  const input = { idempotencyKey: "report-test", guardianRelationId: "31", templateId: "1202", channelPolicy: "ALIMTALK_FIRST" as const, reissueLink: true, linkExpiresAt: "2027-01-01T00:00:00Z" };
  await expect(sendReportMessage(requester, scope, input)).resolves.toMatchObject({ id: "71", channel: "ALIMTALK", status: "UNKNOWN", retryable: false });
  await retryReportMessage(requester, scope, "71");
  expect(calls[0]).toEqual({ path: "/v1/portal-reports/enrollments/51/semesters/101/phases/BEGINNING/link-messages", method: "POST", body: { ...input, guardianRelationId: 31, templateId: 1202 } });
  expect(calls[1].path).toBe("/v1/portal-reports/enrollments/51/semesters/101/phases/BEGINNING/link-messages/71/retry");
});
test("리포트 수신 불가·이름 없는 보호자와 발송 이력을 그대로 읽는다", async () => {
  await expect(getReportMessages(mock([result]).requester, scope)).resolves.toHaveLength(1);
  await expect(getReportRecipients(mock([{ guardianRelationId: 31, guardianName: null, guardianRelationship: "MOTHER", phoneLast4: null, primary: true, receivable: false, existingLinkUsable: false }]).requester, scope)).resolves.toMatchObject([{ guardianRelationId: "31", receivable: false }]);
  await expect(getReportMessages(mock([{ ...result, status: "SUCCESS" }]).requester, scope)).rejects.toThrow();
});

test("변수 연결과 확정 인원 경고는 서버 값을 보존한다", () => {
  const template = { id: 12, code: "NOTICE", name: "안내", content: "#{이름}", channel: "ALIMTALK", active: true, version: 0, providerBinding: null, variableBindings: { 이름: "STUDENT_NAME" } };
  expect(parseMessageTemplate(template).variableBindings).toEqual({ 이름: "STUDENT_NAME" });
  // A field outside the allowed list (for example a phone number) is never bound; the variable stays manual input.
  expect(parseMessageTemplate({ ...template, variableBindings: { 이름: "PHONE" } }).variableBindings).toEqual({});
  const campaign = { id: 1, idempotencyKey: "mock", title: "안내", targetType: "CUSTOM", templateName: null, content: "안내", status: "COMPLETED", recipientCount: 100, sentCount: 100, sentAt: null, scheduledAt: null, createdAt: "2026-12-10T00:00:00Z", version: 0, recipients: [], unusualRecipientCount: true, recipientCountAverage: 12.5, recipientCountSampleSize: 4 };
  expect(parseMessageCampaign(campaign)).toMatchObject({ unusualRecipientCount: true, recipientCountAverage: 12.5, recipientCountSampleSize: 4 });
});
