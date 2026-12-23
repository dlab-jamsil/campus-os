import { mkdir } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";

/** Mocks the BE #452 contract (cancel, archive/restore/delete, smsConsentStatus) on top of the core API mock. */
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const delivery = { id: 901, studentId: 4, studentName: "샘플학생01", guardianRelationId: 31, guardianId: 41, guardianName: "김보호", guardianRelationship: "MOTHER", maskedPhone: "010-****-5678", content: "수업 안내", status: "FAILED", failureReason: "공급자 거절", attemptCount: 1, retryable: false, sentAt: null, version: 1 };
const campaign = (id: number, title: string, status: string, scheduledAt: string | null, recipients: unknown[] = []) => ({ id, idempotencyKey: `cancel-${id}`, title, targetType: "CLASS", templateName: null, content: "수업 안내", status, recipientCount: 12, sentCount: 0, sentAt: null, scheduledAt, canceledAt: null as string | null, createdAt: "2026-12-10T01:00:00Z", version: 1, recipients });

async function installMessages(page: Page) {
  const campaigns = [campaign(3001, "겨울방학 특강 안내", "SCHEDULED", inDays(3)), campaign(3002, "12월 수업 일정 변경 안내", "SCHEDULED", inDays(1)), campaign(3000, "기존 휴강 안내", "PARTIALLY_FAILED", null, [delivery])];
  const cancels: number[] = [];
  await page.route("**/api/v1/messages**", async route => {
    const request = route.request(); const url = new URL(request.url());
    const cancel = url.pathname.match(/\/messages\/(\d+)\/cancel$/);
    if (cancel && request.method() === "POST") {
      const id = Number(cancel[1]); cancels.push(id);
      if (id === 3002) return route.fulfill({ status: 409, json: { code: "MESSAGE_CANCEL_SCHEDULE_PASSED", message: "internal detail" } });
      const index = campaigns.findIndex(item => item.id === id);
      campaigns[index] = { ...campaigns[index], status: "CANCELED", canceledAt: "2026-12-12T02:00:00Z", version: 2 };
      return route.fulfill({ json: campaigns[index] });
    }
    if (request.method() !== "GET") return route.fallback();
    if (url.pathname.endsWith("/status-summary")) return route.fulfill({ json: { needsConfirmationCount: 0, failedCount: 1, scheduledCount: campaigns.filter(item => item.status === "SCHEDULED").length, canceledCount: campaigns.filter(item => item.status === "CANCELED").length, practiceMode: true, smsStub: true, alimtalkStub: true, senderNumberConfigured: false, kakaoChannelConfigured: false } });
    if (url.pathname.endsWith("/messages")) return route.fulfill({ json: { content: campaigns, page: 0, size: 20, totalElements: campaigns.length, totalPages: 1 } });
    const found = campaigns.find(item => url.pathname.endsWith(`/messages/${item.id}`));
    return found ? route.fulfill({ json: found }) : route.fallback();
  });
  return cancels;
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 예약 시각 전 발송을 확인 후 취소하고, 취소할 수 없으면 이유를 알린다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const cancels = await installMessages(page);
    await page.goto("/messages"); await loginAs(page, "관리자");
    await page.getByRole("tab", { name: /문자 기록/ }).click();

    const scheduled = page.getByRole("region", { name: "예약된 발송 2건" });
    await expect(scheduled.getByRole("button", { name: "겨울방학 특강 안내 예약 취소" })).toBeVisible();
    const buttons = await Promise.all(["12월 수업 일정 변경 안내", "겨울방학 특강 안내"].map(title => scheduled.getByRole("button", { name: `${title} 예약 취소` }).boundingBox()));
    if (viewport.width === 1280) expect(Math.abs(buttons[0]!.x - buttons[1]!.x)).toBeLessThanOrEqual(1);
    for (const box of buttons) { expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width); expect(box!.height).toBeGreaterThanOrEqual(viewport.width === 390 ? 44 : 40); }
    await capture(page, "history-scheduled", viewport.width);

    await scheduled.getByRole("button", { name: "겨울방학 특강 안내 예약 취소" }).click();
    const dialog = page.getByRole("dialog", { name: "예약을 취소할까요?" });
    await expect(dialog).toContainText("‘겨울방학 특강 안내’");
    await expect(dialog).toContainText("취소하면 이 문자는 보내지 않습니다.");
    await expect(dialog.getByRole("button", { name: "그대로 두기" })).toBeFocused();
    await dialog.getByRole("button", { name: "그대로 두기" }).click();
    expect(cancels).toEqual([]);

    await scheduled.getByRole("button", { name: "겨울방학 특강 안내 예약 취소" }).click();
    await dialog.getByRole("button", { name: "예약 취소", exact: true }).click();
    await expect(page.getByText("예약을 취소했습니다.", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "예약된 발송 1건" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "발송 기록" })).toBeFocused();
    expect(cancels).toEqual([3001]);

    await page.getByRole("region", { name: "예약된 발송 1건" }).getByRole("button", { name: "12월 수업 일정 변경 안내 예약 취소" }).click();
    await page.getByRole("dialog", { name: "예약을 취소할까요?" }).getByRole("button", { name: "예약 취소", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("예약 시각이 지나 곧 발송됩니다. 취소할 수 없으니 발송 결과를 확인해 주세요.");
    await expect(page.getByRole("alert")).not.toContainText("internal detail");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await page.getByLabel("발송 선택").selectOption("3001");
    await expect(page.getByText("예약을 취소한 발송입니다. 문자를 보내지 않았습니다.")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "대상:" })).toContainText("취소됨");
    await expect(page.getByRole("button", { name: "예약 취소", exact: true })).toHaveCount(0);
    await capture(page, "history-canceled", viewport.width);
  });
}

test("발송 실패 수신자에서 학생 상세의 보호자 정보로 이동하고 수신 거부를 저장·되돌리며 실패하면 원래대로 둔다", async ({ page }) => {
  await installMessages(page);
  const consents: { path: string; body: unknown }[] = [];
  await installStudentWithConsent(page, consents);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: /문자 기록/ }).click();
  await page.getByRole("link", { name: "보호자 정보 보기" }).click();
  await expect(page).toHaveURL(/\/students\?student=4&guardian=31$/);
  const focused = page.getByRole("listitem", { name: "어머니 보호자 정보" });
  await expect(focused).toBeFocused();

  const mother = page.getByRole("switch", { name: "어머니 문자 수신 거부" });
  await expect(mother).toHaveAttribute("aria-checked", "false");
  await expect(focused).toContainText("동의 여부를 확인하기 전입니다.");
  await mother.click();
  await expect(mother).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("status").filter({ hasText: "어머니 문자 수신 거부를 켰습니다." })).toBeVisible();
  await capture(page, "student-guardian-opt-out", 1280);
  await page.getByRole("button", { name: "되돌리기" }).click();
  await expect(mother).toHaveAttribute("aria-checked", "false");
  expect(consents).toEqual([{ path: "/api/v1/messages/consents/31", body: { status: "OPTED_OUT" } }, { path: "/api/v1/messages/consents/31", body: { status: "UNKNOWN" } }]);

  const father = page.getByRole("switch", { name: "아버지 문자 수신 거부" });
  await expect(father).toHaveAttribute("aria-checked", "true");
  await father.click();
  await expect(page.getByRole("alert")).toContainText("잠시 후 다시 시도해 주세요.");
  await expect(father).toHaveAttribute("aria-checked", "true");
});

test("390px 보호자 수신 거부 스위치는 터치 높이를 지키고 가로로 넘치지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installStudentWithConsent(page, []);
  await page.goto("/students?student=4&guardian=32"); await loginAs(page, "관리자");
  const father = page.getByRole("switch", { name: "아버지 문자 수신 거부" });
  await expect(father).toBeVisible();
  expect((await father.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await capture(page, "student-guardian-opt-out", 390);
});

test("강사는 보호자 수신 거부 상태를 읽기만 한다", async ({ page }) => {
  await installStudentWithConsent(page, []);
  await page.goto("/students?student=4&guardian=32"); await loginAs(page, "Young 강사");
  await expect(page.getByRole("listitem", { name: "아버지 보호자 정보" })).toContainText("문자 수신 거부 켜짐");
  await expect(page.getByRole("switch")).toHaveCount(0);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 템플릿을 보관하고 보관된 템플릿 포함 보기에서 다시 사용하거나 삭제한다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const text = { id: 1201, code: "HOLIDAY", name: "휴강 안내", content: "{{student}} 학생 휴강 안내입니다.", channel: "TEXT", providerBinding: null, active: true, version: 1 };
    const old = { id: 1205, code: "OLD", name: "지난 학기 안내", content: "지난 학기 안내입니다.", channel: "TEXT", providerBinding: null, active: false, version: 3 };
    const unused = { id: 1206, code: "DRAFT", name: "쓰지 않은 초안", content: "초안입니다.", channel: "TEXT", providerBinding: null, active: false, version: 1 };
    let templates = [text, old, unused];
    const calls: string[] = [];
    await page.route("**/api/v1/messages/templates**", async route => {
      const request = route.request(); const url = new URL(request.url()); const call = `${request.method()} ${url.pathname}${url.search}`;
      if (request.method() === "GET" && url.pathname.endsWith("/messages/templates")) { calls.push(call); return route.fulfill({ json: url.searchParams.get("includeInactive") === "true" ? templates : templates.filter(item => item.active) }); }
      calls.push(call);
      if (request.method() === "DELETE" && url.pathname.endsWith("/1201")) { templates = templates.map(item => item.id === 1201 ? { ...item, active: false, version: 2 } : item); return route.fulfill({ status: 204, body: "" }); }
      if (request.method() === "POST" && url.pathname.endsWith("/1201/restore")) { templates = templates.map(item => item.id === 1201 ? { ...item, active: true, version: 3 } : item); return route.fulfill({ json: templates.find(item => item.id === 1201) }); }
      if (request.method() === "DELETE" && url.pathname.endsWith("/1205/permanent")) return route.fulfill({ status: 409, json: { code: "DELETE_HISTORY_EXISTS", message: "internal", blockingHistory: ["message_campaigns"] } });
      if (request.method() === "DELETE" && url.pathname.endsWith("/1206/permanent")) { templates = templates.filter(item => item.id !== 1206); return route.fulfill({ status: 204, body: "" }); }
      return route.fallback();
    });
    await page.goto("/messages"); await loginAs(page, "관리자");
    const template = page.getByRole("combobox", { name: "템플릿", exact: true });
    const content = page.getByRole("textbox", { name: "발송 내용" });
    await content.fill("직접 작성한 안내입니다.");
    await template.selectOption("1201");
    await page.getByRole("tab", { name: "템플릿", exact: true }).click();
    const list = page.getByLabel("템플릿 목록");
    await expect(list.getByRole("button")).toHaveCount(1);
    expect(calls[0]).toBe("GET /api/v1/messages/templates?includeInactive=true");

    await list.getByRole("button", { name: /휴강 안내/ }).click();
    await page.getByRole("button", { name: "보관", exact: true }).click();
    const archiveDialog = page.getByRole("dialog", { name: "템플릿을 보관할까요?" });
    await expect(archiveDialog).toContainText("발송 기록은 그대로 남고, 보관된 템플릿 포함 보기에서 다시 사용할 수 있습니다.");
    await archiveDialog.getByRole("button", { name: "보관", exact: true }).click();
    await expect.poll(() => calls).toContain("DELETE /api/v1/messages/templates/1201?version=1");
    await expect(page.getByText("문자 템플릿을 보관했습니다.")).toBeVisible();
    await expect(list.getByRole("button", { name: /휴강 안내/ })).toHaveCount(0);

    await page.getByRole("tab", { name: "새 발송" }).click();
    await expect(template.locator("option:checked")).toHaveText("사용할 수 없는 템플릿");
    await expect(template.locator("option:checked")).toBeDisabled();
    await template.selectOption("");
    await expect(content).toHaveValue("직접 작성한 안내입니다.");
    await page.getByRole("tab", { name: "템플릿", exact: true }).click();

    const toggle = page.getByRole("button", { name: /보관된 템플릿 포함/ });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(list.getByRole("button")).toHaveCount(3);
    await list.getByRole("button", { name: /휴강 안내/ }).click();
    await expect(list.getByRole("button", { name: /휴강 안내/ })).toContainText("보관됨");
    await expect(page.getByRole("button", { name: "이 템플릿으로 작성" })).toHaveCount(0);
    await capture(page, "templates-archived", viewport.width);
    await page.getByRole("button", { name: "다시 사용", exact: true }).click();
    await expect.poll(() => calls).toContain("POST /api/v1/messages/templates/1201/restore?version=2");
    await expect(page.getByRole("button", { name: "이 템플릿으로 작성" })).toBeVisible();

    await list.getByRole("button", { name: /지난 학기 안내/ }).click();
    await page.getByRole("button", { name: "삭제", exact: true }).click();
    const deleteDialog = page.getByRole("dialog", { name: "템플릿을 삭제할까요?" });
    await expect(deleteDialog).toContainText("삭제하면 되돌릴 수 없습니다.");
    await expect(deleteDialog.getByRole("button", { name: "취소" })).toBeFocused();
    await deleteDialog.getByRole("button", { name: "삭제", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("발송 기록이 있어 삭제할 수 없습니다. 보관해 두면 목록과 새 발송에서 숨겨집니다.");
    await expect(list.getByRole("button", { name: /지난 학기 안내/ })).toBeVisible();

    await list.getByRole("button", { name: /쓰지 않은 초안/ }).click();
    await page.getByRole("button", { name: "삭제", exact: true }).click();
    await page.getByRole("dialog", { name: "템플릿을 삭제할까요?" }).getByRole("button", { name: "삭제", exact: true }).click();
    await expect(page.getByText("문자 템플릿을 삭제했습니다.")).toBeVisible();
    await expect(list.getByRole("button", { name: /쓰지 않은 초안/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

async function installStudentWithConsent(page: Page, consents: { path: string; body: unknown }[]) {
  const guardians = [
    { relationId: 31, guardianId: 41, name: "김보호", phone: "010-0000-5678", contactMemo: "문자 우선", relationship: "MOTHER", primary: true, smsConsentStatus: "UNKNOWN" },
    { relationId: 32, guardianId: 42, name: "이보호", phone: "010-0000-8765", contactMemo: "저녁 연락", relationship: "FATHER", primary: false, smsConsentStatus: "OPTED_OUT" },
  ];
  await page.route("**/api/v1/students/4", route => route.request().method() === "GET" ? route.fulfill({ json: { studentId: 4, name: "샘플학생01", birthDate: "2014-01-02", schoolName: "예시초", grade: "초5", phone: "010-0000-2222", email: "kid@example.com", address: "서울 예시구", memo: null, status: "ACTIVE", guardians, activeEnrollments: [{ enrollmentId: 51, enrollmentStatus: "ENROLLED", classId: 61, className: "토요 파이썬", courseId: 71, courseName: "Python C1", instructorId: 2, instructorName: "Young" }], progressSummaries: [{ progressId: 81, courseId: 71, stageId: 91, stageName: "C1 반복문" }], tabCounts: { attendance: 1, feedback: 1, operations: 1 } } }) : route.fallback());
  await page.route("**/api/v1/messages/consents/*", async route => {
    const url = new URL(route.request().url()); const body = route.request().postDataJSON() as { status: string };
    if (url.pathname.endsWith("/32")) return route.fulfill({ status: 503, json: { message: "잠시 후 다시 시도해 주세요." } });
    consents.push({ path: url.pathname, body });
    return route.fulfill({ json: { guardianRelationId: 31, status: body.status, changedAt: "2026-12-12T02:00:00Z" } });
  });
}

async function capture(page: Page, name: string, width: number, fullPage = !name.startsWith("student")) {
  if (process.env.CAPTURE_MESSAGE_CANCEL !== "1") return;
  await mkdir("docs/reviews/29-message-cancel-archive-opt-out", { recursive: true });
  await page.screenshot({ path: `docs/reviews/29-message-cancel-archive-opt-out/${name}-${width}.png`, fullPage, animations: "disabled" });
}
