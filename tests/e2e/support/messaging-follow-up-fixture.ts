import type { Page } from "@playwright/test";
export async function installMessages(page: Page, options?: { content: string; fallbackContent: string; alimtalkSendable: boolean; defaultChannelPolicy?: "ALIMTALK_ONLY" | "ALIMTALK_FIRST"; variableBindings?: Record<string, string> }) {
  const mutations: { path: string; body: Record<string, unknown> }[] = [];
  let template = { id: 1202, code: "NOTICE", name: "수업 알림", content: "#{학생이름} 학생 수업 안내", channel: "ALIMTALK", fallbackContent: "#{학생이름} 학생 대체 안내", defaultChannelPolicy: "ALIMTALK_FIRST", purpose: "INFORMATIONAL", variables: ["학생이름"], alimtalkSendable: false, active: true, version: 1, providerBinding: { id: 2201, provider: "PPURIO", channel: "ALIMTALK", providerTemplateId: null as string | null, status: "UNLINKED", revision: 1, providerRevision: null, lastSyncedAt: null, failureCode: null, version: 0 } };
  if (options) template = { ...template, ...options };
  const delivery = { id: 901, studentId: 4, studentName: "샘플학생01", guardianRelationId: 31, guardianId: 41, guardianName: null, guardianRelationship: "MOTHER", maskedPhone: "010-****-5678", content: "수업 안내", status: "UNKNOWN", failureReason: null, attemptCount: 1, retryable: true, sentAt: null, version: 1, channel: "ALIMTALK", providerReferenceKey: "mock-reference", fallbackOfDeliveryId: null as number | null, fallbackDeliveryId: null as number | null, providerResendAllowed: false };
  let campaign = { id: 801, idempotencyKey: "mock-campaign", title: "수업 안내", targetType: "STUDENT", templateName: "수업 알림", content: "수업 안내", status: "PARTIALLY_FAILED", recipientCount: 2, sentCount: 1, sentAt: null, scheduledAt: null, createdAt: "2026-12-10T06:00:00Z", version: 2, unusualRecipientCount: true, recipientCountAverage: 0.5, recipientCountSampleSize: 4, recipients: [delivery, { ...delivery, id: 902, status: "FAILED", fallbackDeliveryId: 903 }, { ...delivery, id: 903, status: "SENT", channel: "SMS", fallbackOfDeliveryId: 902 }] };
  const events: Record<string, unknown>[] = [];
  await page.route("**/api/v1/messages**", async route => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    const body = route.request().postDataJSON() as Record<string, unknown> | null;
    const ok = (data: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(data) });
    if (method === "GET") {
      if (path.endsWith("/status-summary")) return ok({ needsConfirmationCount: 3, failedCount: 2, practiceMode: true, smsStub: true, alimtalkStub: true, senderNumberConfigured: false, kakaoChannelConfigured: false });
      if (path.endsWith("/events")) return ok(events);
      if (path.endsWith("/templates")) return ok([template]);
      if (path.endsWith("/messages")) return ok({ content: [campaign], page: 0, size: 20, totalElements: 1, totalPages: 1 });
      return ok(campaign);
    }
    mutations.push({ path, body: body ?? {} });
    if (path.includes("provider-binding")) {
      const status = path.endsWith("review-request") ? "PENDING" : path.endsWith("revisions") ? "UNLINKED" : String(body?.status);
      template = { ...template, alimtalkSendable: status === "APPROVED", providerBinding: { ...template.providerBinding, status, providerTemplateId: body?.providerTemplateId ? String(body.providerTemplateId) : null, revision: template.providerBinding.revision + (path.endsWith("revisions") ? 1 : 0), version: template.providerBinding.version + 1 } };
      events.push({ id: events.length + 1, revision: template.providerBinding.revision, action: "STATUS_CHANGED", status, providerTemplateId: template.providerBinding.providerTemplateId, content: template.content, fallbackContent: template.fallbackContent, reason: body?.reason ?? null, createdAt: "2026-12-10T06:00:00Z" });
      return ok(template);
    }
    if (path.endsWith("reconciliation")) {
      campaign = { ...campaign, recipients: campaign.recipients.map(item => item.id === 901 ? { ...item, status: body?.result === "ACCEPTED" ? "SENT" : "FAILED" } : item) };
      return ok(campaign.recipients[0]);
    }
    if (path.endsWith("bulk")) return ok(campaign);
    template = { ...template, ...body, id: method === "POST" ? 1203 : template.id } as typeof template;
    return ok(template);
  });
  return mutations;
}
