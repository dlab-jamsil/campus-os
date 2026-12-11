import type { Page } from "@playwright/test";
export const classDelivery = { id: 901, studentId: 5, studentName: "이서윤", guardianRelationId: 701, guardianId: 601, guardianName: "샘플보호자", guardianRelationship: "MOTHER", maskedPhone: "010-****-1234", content: "출결 확인 부탁드립니다.", status: "PENDING", failureReason: null as string | null, attemptCount: 0, retryable: false, sentAt: null as string | null, version: 0 };
export const classCampaign = { id: 801, idempotencyKey: "test-key", title: "수업 문자", targetType: "CLASS", templateName: null, content: classDelivery.content, status: "SENDING", recipientCount: 1, sentCount: 0, sentAt: null, scheduledAt: null, createdAt: "2026-08-22T01:00:00Z", version: 0, recipients: [classDelivery] };
export async function installTeacherMessageMock(page: Page, options: { lostResponse?: boolean; deliveryStatus?: string; lookupStatus?: number; receivable?: boolean; attemptCount?: number; recipientStatus?: number } = {}) {
  let campaign: typeof classCampaign | null = null;
  const writes: Array<{ idempotencyKey: string; content: string; recipients: Array<{ studentId: number; guardianRelationId: number }> }> = [];
  const retries: string[] = []; const reads: string[] = [];
  await page.route("**/api/v1/teacher-class-actions/sessions/*/**", async route => {
    const request = route.request(); const path = new URL(request.url()).pathname;
    if (path.endsWith("/recipients") && options.recipientStatus) return route.fulfill({ status: options.recipientStatus, json: {} });
    if (path.endsWith("/recipients")) return route.fulfill({ json: [
      { studentId: 5, guardianRelationId: 701, relationship: "MOTHER", receivable: options.receivable ?? true },
      { studentId: 5, guardianRelationId: 702, relationship: "FATHER", receivable: true },
      { studentId: 4, guardianRelationId: 703, relationship: "OTHER", receivable: false },
    ] });
    if (path.endsWith("/retry")) { retries.push(path); if (campaign) campaign = { ...campaign, recipients: [{ ...campaign.recipients[0], status: "PENDING", retryable: false, attemptCount: 2 }] }; return route.fulfill({ json: campaign?.recipients[0] }); }
    if (request.method() === "POST") {
      const body = request.postDataJSON(); writes.push(body);
      const status = options.deliveryStatus ?? "PENDING";
      campaign = { ...classCampaign, content: body.content, idempotencyKey: body.idempotencyKey, recipients: [{ ...classDelivery, content: body.content, status, retryable: status === "FAILED", attemptCount: options.attemptCount ?? (status === "PENDING" ? 0 : 1), failureReason: status === "FAILED" ? "공급자 거절" : null }] };
      if (options.lostResponse && writes.length === 1) return route.abort("connectionfailed");
      return route.fulfill({ status: 202, json: campaign });
    }
    reads.push(path);
    return campaign && !options.lookupStatus ? route.fulfill({ json: campaign }) : route.fulfill({ status: options.lookupStatus ?? 404, json: {} });
  });
  return { writes, retries, reads, setCampaign: (value: typeof classCampaign) => { campaign = value; } };
}
