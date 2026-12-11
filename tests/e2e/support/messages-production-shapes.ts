import type { Page } from "@playwright/test";

/**
 * /v1/messages responses in shapes the backend DTOs allow but older fixtures never sent (#13).
 * - Semester feedback sends insert deliveries without recipient_relation_id and student_name_snapshot,
 *   so studentName, guardianRelationId and guardianRelationship are null.
 * - Permanently deleted students and guardians become null through ON DELETE SET NULL.
 * - Enum values the screen does not know yet must render as unknown instead of rejecting the list.
 */
const baseDelivery = {
  id: 951, studentId: 4, studentName: "샘플학생01", guardianRelationId: 31, guardianId: 41, guardianName: null, guardianRelationship: "MOTHER",
  maskedPhone: "010-****-5678", content: "수업 안내", status: "SENT", failureReason: null, attemptCount: 1, retryable: false,
  sentAt: "2026-12-10T06:00:01.123456Z", providerReferenceKey: "mock-reference", version: 1, channel: "SMS",
  fallbackOfDeliveryId: null, fallbackDeliveryId: null, providerResendAllowed: false,
};
const baseCampaign = {
  id: 851, idempotencyKey: "mock-campaign", title: "수업 안내", targetType: "STUDENT", templateName: "직접 작성", content: "수업 안내",
  status: "COMPLETED", recipientCount: 1, sentCount: 1, sentAt: "2026-12-10T06:00:01Z", scheduledAt: null, createdAt: "2026-12-10T06:00:00Z",
  version: 2, channelPolicy: "SMS_ONLY", purpose: "INFORMATIONAL", unusualRecipientCount: false, recipientCountAverage: 0.0, recipientCountSampleSize: 0,
};

export const feedbackCampaign = {
  ...baseCampaign, id: 852, idempotencyKey: "feedback-send:1:2", title: "학기 피드백", content: "학기 피드백 본문",
  recipients: [{ ...baseDelivery, id: 952, studentName: null, guardianRelationId: null, guardianRelationship: null, guardianName: "샘플보호자", content: "학기 피드백 본문" }],
};
export const deletedStudentCampaign = {
  ...baseCampaign, id: 853, idempotencyKey: "deleted-student", title: "삭제된 학생 안내", status: "PARTIALLY_FAILED",
  recipients: [{ ...baseDelivery, id: 953, studentId: null, guardianId: null, guardianRelationId: null, status: "FAILED", failureReason: "수신 거부", retryable: true }],
};
export const futureEnumCampaign = {
  ...baseCampaign, id: 854, idempotencyKey: "future-enum", title: "새 상태 안내", targetType: "GUARDIAN_GROUP", status: "ARCHIVED", channelPolicy: "SMS_FIRST",
  recipients: [{ ...baseDelivery, id: 954, status: "BOUNCED", channel: "RCS" }],
};
/** Missing required content: only this campaign is skipped, the rest still render. */
export const unreadableCampaign = { ...baseCampaign, id: 855, idempotencyKey: "broken", content: undefined, recipients: [] };

export const productionCampaigns = [feedbackCampaign, deletedStudentCampaign, futureEnumCampaign, unreadableCampaign];
export const productionCampaignPage = { content: productionCampaigns, page: 0, size: 20, totalElements: productionCampaigns.length, totalPages: 1 };

export const futureEnumTemplate = {
  id: 1251, code: "FUTURE", name: "새 채널 안내", content: "#{학생이름} 안내 #{반이름}", channel: "KAKAO_BRAND", providerBinding: null,
  active: true, version: 1, fallbackContent: null, defaultChannelPolicy: "SMS_FIRST", purpose: "INFORMATIONAL", variables: null, alimtalkSendable: false, variableBindings: {},
};
export const reviewingTemplate = {
  id: 1252, code: "REVIEW", name: "심사 안내", content: "#{학생이름} 학생 안내 #{반이름}", channel: "ALIMTALK", fallbackContent: "#{학생이름} 학생 문자 안내",
  defaultChannelPolicy: "BRAND_FIRST", purpose: "PROMOTION", variables: ["학생이름", "반이름"], alimtalkSendable: false, active: true, version: 1,
  variableBindings: { 학생이름: "STUDENT_NAME", 반이름: "COURSE_LEVEL" },
  providerBinding: { id: 2251, provider: "PPURIO", channel: "ALIMTALK", providerTemplateId: null, status: "IN_REVIEW", providerRevision: null, lastSyncedAt: null, failureCode: null, version: 0, revision: 1, statusReason: null, statusChangedAt: null, approvedContent: null, approvedFallbackContent: null },
};
export const productionTemplates = [reviewingTemplate, futureEnumTemplate];
export const productionBindingEvents = [{ id: 1, revision: 1, action: "REVIEW_REQUESTED", previousStatus: "UNLINKED", status: "IN_REVIEW", providerTemplateId: null, content: "원문", fallbackContent: null, reason: null, actorAccountId: 1, createdAt: "2026-12-10T06:00:00Z" }];
export const productionAttendanceSettings = {
  version: 1, enabled: false, startsAt: "08:00:00", endsAt: "21:00:00", absenceAfterMinutes: 20,
  templates: [
    { kind: "ARRIVAL", templateId: null, supported: true, state: "NOT_CONNECTED" },
    { kind: "ABSENCE", templateId: null, supported: true, state: "PAUSED" },
    { kind: "LATE", templateId: null, supported: true, state: "NOT_CONNECTED" },
    { kind: "DEPARTURE", templateId: null, supported: false, state: "NOT_CONNECTED" },
  ],
};

export async function installProductionShapedMessages(page: Page) {
  const ok = (data: unknown) => ({ contentType: "application/json", body: JSON.stringify(data) });
  await page.route("**/api/v1/campus/settings/attendance-notifications", route => route.fulfill(ok(productionAttendanceSettings)));
  await page.route("**/api/v1/messages**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() !== "GET") return route.fulfill({ status: 405, ...ok({ message: "not mocked" }) });
    if (path.endsWith("/status-summary")) return route.fulfill(ok({ needsConfirmationCount: 0, failedCount: 1, practiceMode: false, smsStub: false, alimtalkStub: false, senderNumberConfigured: true, kakaoChannelConfigured: true }));
    if (path.endsWith("/events")) return route.fulfill(ok(productionBindingEvents));
    if (path.endsWith("/templates")) return route.fulfill(ok(productionTemplates));
    if (path.endsWith("/messages")) return route.fulfill(ok(productionCampaignPage));
    const id = Number(path.split("/").pop());
    return route.fulfill(ok(productionCampaigns.find(item => item.id === id) ?? feedbackCampaign));
  });
}
