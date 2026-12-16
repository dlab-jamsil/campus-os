import { mkdir } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test, loginAs, loginWithCredentials } from "./support/core-flow-fixture";
import { installMessages } from "./support/messaging-follow-up-fixture";
import { installPortalReportMock } from "./support/portal-report-fixture";

async function attendanceMock(page: Page) {
  let settings = { version: 2, enabled: false, startsAt: "08:00:00", endsAt: "21:00:00", absenceAfterMinutes: 20, templates: ["ARRIVAL", "ABSENCE", "LATE", "DEPARTURE"].map(kind => ({ kind, templateId: null as number | null, supported: kind !== "DEPARTURE", state: "NOT_CONNECTED" })) };
  const writes: Record<string, unknown>[] = [];
  const control = { conflict: false };
  await page.route("**/api/v1/campus/settings/attendance-notifications", route => {
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON(); writes.push(body);
      if (control.conflict) { control.conflict = false; return route.fulfill({ status: 409, json: { message: "설정이 변경되었습니다. 다시 불러와 주세요." } }); }
      settings = { ...settings, ...body, version: settings.version + 1, templates: settings.templates.map(item => ({ ...item, templateId: body.templates[item.kind], state: body.templates[item.kind] ? "SMS_ONLY_FALLBACK" : "NOT_CONNECTED" })) };
    }
    return route.fulfill({ json: settings });
  });
  return { writes, control };
}
async function capture(page: Page, name: string, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const modal = await page.getByRole("dialog").count() > 0;
  if (!modal) await page.locator("h1").evaluate(node => { node.tabIndex = -1; node.focus(); window.scrollTo(0, 0); });
  if (modal && name === "bindings") await page.getByRole("region", { name: "학생 정보 연결" }).scrollIntoViewIfNeeded();
  if (modal && name === "report") await page.locator(".schedule-modal-content").evaluate(node => { node.scrollTop = 0; });
  if (process.env.CAPTURE_MESSAGING === "1") { await mkdir("docs/reviews/611-messaging", { recursive: true }); await page.screenshot({ path: `docs/reviews/611-messaging/${name}-${width}.png`, fullPage: !modal, animations: "disabled" }); }
}
for (const width of [1280, 768, 390]) {
  test(`${width}px 출석 알림은 실제 저장하고 서버 집계와 변수 연결을 표시한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    const mutations = await installMessages(page); const mock = await attendanceMock(page);
    await page.goto("/messages"); await loginAs(page, "관리자");
    await expect(page.getByRole("tab", { name: /문자 기록/ }).getByLabel("확인 필요 3건")).toBeVisible();
    await expect(page.getByText("연습 모드: 실제로 보내지지 않습니다", { exact: true })).toHaveCount(0);
    await page.getByRole("tab", { name: "자동 알림" }).click();
    await page.getByLabel("출석 알림 사용").check();
    await expect(page.getByRole("button", { name: "출석 알림 저장" })).toBeDisabled();
    await page.getByLabel("등원 템플릿").selectOption("1202");
    await page.getByLabel("발송 시작").fill("09:00"); await page.getByLabel("결석 판정", { exact: false }).fill("25");
    await page.getByRole("button", { name: "출석 알림 저장" }).click();
    await expect(page.getByText("출석 알림 설정을 저장했습니다.")).toBeVisible();
    expect(mock.writes[0]).toMatchObject({ version: 2, startsAt: "09:00:00", enabled: true, absenceAfterMinutes: 25, templates: { ARRIVAL: 1202, DEPARTURE: null } });
    await expect(page.getByText("하원 기록 기능 후 사용")).toBeVisible();
    const bounds = await page.locator('input[type="time"], input[type="number"]').evaluateAll(nodes => nodes.map(node => { const b = node.getBoundingClientRect(); return { y: b.y, h: b.height, right: b.right }; }));
    expect(bounds.every(b => b.h >= 40 && b.right <= width)).toBe(true);
    if (width === 1280) expect(new Set(bounds.map(b => b.y)).size).toBe(1);
    await capture(page, "automatic", width);
    await page.getByRole("tab", { name: /문자 기록/ }).click();
    await expect(page.getByText(/이전 30일 단체 발송 4건 평균 0.5명/)).toBeVisible();
    await capture(page, "history", width);
    await page.getByRole("tab", { name: "템플릿", exact: true }).click();
    await page.getByRole("button", { name: "내용 수정", exact: true }).click();
    await page.getByRole("combobox", { name: "#{학생이름} → [*1*]", exact: true }).selectOption("STUDENT_NAME");
    await capture(page, "bindings", width);
    await page.getByRole("button", { name: "템플릿 저장", exact: true }).click();
    expect(mutations.at(-1)?.body).toMatchObject({ variableBindings: { 학생이름: "STUDENT_NAME" } });
    await page.reload(); await page.getByRole("tab", { name: "자동 알림" }).click();
    await expect(page.getByLabel("발송 시작")).toHaveValue("09:00");
  });
}

test("출석 설정 충돌은 성공 표시 없이 재조회하고, 상태 조회 실패를 0건으로 만들지 않는다", async ({ page }) => {
  await installMessages(page); const mock = await attendanceMock(page); mock.control.conflict = true;
  await page.goto("/messages"); await loginAs(page, "관리자"); await page.getByRole("tab", { name: "자동 알림" }).click();
  await page.getByRole("button", { name: "출석 알림 저장" }).click();
  await expect(page.getByText("출석 알림 설정을 저장했습니다.")).toHaveCount(0);
  await page.getByRole("button", { name: "최신 설정 다시 불러오기" }).click();
  await expect(page.getByLabel("발송 시작")).toHaveValue("08:00");
  await page.route("**/api/v1/messages/status-summary", route => route.fulfill({ status: 503, json: {} }));
  await page.reload(); await expect(page.getByRole("button", { name: "상태 다시 불러오기" })).toBeVisible();
  await expect(page.getByLabel("확인 필요 0건")).toHaveCount(0);
  await expect(page.getByText("연습 모드: 실제로 보내지지 않습니다", { exact: true })).toHaveCount(0);
});

test("운영 모드와 직원은 연습 배너와 관리자 자동 알림 탭을 표시하지 않는다", async ({ page }) => {
  await installMessages(page);
  await page.route("**/api/v1/messages/status-summary", route => route.fulfill({ json: { needsConfirmationCount: 1, failedCount: 4, practiceMode: false, smsStub: false, alimtalkStub: false, senderNumberConfigured: true, kakaoChannelConfigured: true } }));
  await page.goto("/messages"); await loginWithCredentials(page, "staff");
  await expect(page.getByRole("tab", { name: /문자 기록/ })).toBeVisible();
  await expect(page.getByRole("tab", { name: "자동 알림" })).toHaveCount(0);
  await expect(page.getByText("연습 모드: 실제로 보내지지 않습니다", { exact: true })).toHaveCount(0);
});

async function reportMock(page: Page, existing = false) {
  const mock = await installPortalReportMock(page); mock.state.exists = true; mock.state.report.published = true; mock.state.report.status = "PUBLISHED";
  const requests: { path: string; body: Record<string, unknown> }[] = [];
  const recipient = { guardianRelationId: 31, guardianName: null, guardianRelationship: "MOTHER", phoneLast4: "5678", primary: true, receivable: true, existingLinkUsable: existing };
  const result = { id: 71, guardianName: null, guardianRelationship: "MOTHER", phoneLast4: "5678", linkAction: "EXISTING_LINK", revokedOtherGuardianLink: false, status: "FAILED", failureReason: "발송 실패", retryable: true, createdAt: "2026-12-10T06:00:00Z", channel: "SMS", content: "기존에 받으신 링크로 확인해 주세요.", senderName: "관리자" };
  await page.route("**/api/v1/portal-reports/**/link-messages**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("recipients")) return route.fulfill({ json: [recipient, { ...recipient, guardianRelationId: 32, primary: false, guardianRelationship: "FATHER", existingLinkUsable: false }] });
    if (route.request().method() === "GET") return route.fulfill({ json: [result, { ...result, id: 72, status: "UNKNOWN", retryable: false }] });
    requests.push({ path, body: route.request().postDataJSON() ?? {} }); recipient.existingLinkUsable = true;
    return route.fulfill({ status: 202, json: { ...result, status: "SENT", retryable: false, failureReason: null } });
  });
  return requests;
}
for (const width of [1280, 768, 390]) {
  test(`${width}px 관리자 리포트는 보호자 선택과 새 링크 확인 후 발송하고 실패만 재시도한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    await installMessages(page); const calls = await reportMock(page);
    await page.goto("/feedback"); await loginAs(page, "관리자");
    await page.getByRole("button", { name: "포털 리포트", exact: true }).click();
    await page.getByRole("button", { name: "리포트 보내기", exact: true }).click();
    await expect(page.getByLabel("수신 보호자")).toHaveValue("31");
    await expect(page.getByRole("button", { name: "리포트 발송 내용 확인" })).toBeDisabled();
    await page.getByLabel("새 링크 만료 일시").fill(new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 16));
    await expect(page.getByText(/다른 보호자에게 보낸 링크를 포함해 이 학생의 기존 링크가 모두 만료됩니다/)).toBeVisible();
    await page.getByRole("button", { name: "리포트 발송 내용 확인" }).click();
    await capture(page, "report", width);
    await page.getByRole("button", { name: "리포트 발송 접수" }).click();
    expect(calls[0].body).toMatchObject({ guardianRelationId: 31, reissueLink: false, templateId: null, channelPolicy: "SMS_ONLY" });
    expect(calls[0].body.linkExpiresAt).toBeTruthy();
    await page.getByRole("button", { name: "보호자·이력 새로고침" }).click();
    await expect(page.getByRole("button", { name: "실패 안내 재시도" })).toHaveCount(1);
    await page.getByRole("button", { name: "실패 안내 재시도" }).click();
    expect(calls.at(-1)?.path).toContain("/71/retry");
  });
}
test("강사는 템플릿 조회 없이 기존 링크 문자만 보내고 새 링크는 관리자에게 요청한다", async ({ page }) => {
  const calls = await reportMock(page, true); const templateReads: string[] = [];
  page.on("request", request => { if (request.url().includes("/messages/templates")) templateReads.push(request.url()); });
  await page.goto("/feedback"); await loginWithCredentials(page, "young");
  await page.getByRole("button", { name: "포털 리포트", exact: true }).click(); await page.getByRole("button", { name: "리포트 보내기", exact: true }).click();
  await expect(page.getByLabel("수신 보호자")).toHaveValue("31");
  await expect(page.getByLabel("리포트 안내 템플릿")).toHaveCount(0);
  await page.getByRole("button", { name: "리포트 발송 내용 확인" }).click(); await page.getByRole("button", { name: "리포트 발송 접수" }).click();
  await expect(page.getByText(/리포트 안내를 접수했습니다/)).toBeVisible();
  expect(calls[0].body.channelPolicy).toBe("SMS_ONLY"); expect(templateReads).toEqual([]);
  await page.getByLabel("수신 보호자").selectOption("32");
  await expect(page.getByText(/관리자에게 새 링크 발급을 요청해 주세요/)).toBeVisible();
  await expect(page.getByRole("button", { name: "리포트 발송 내용 확인" })).toBeDisabled();
});

for (const field of ["link", "parentCode", "numbered"]) test(`관리자는 리포트 알림톡 ${field} 선택 후 불확실한 접수 재요청에 같은 키를 사용한다`, async ({ page }) => {
  await reportMock(page, true);
  await page.route(url => url.pathname === "/api/v1/messages/templates", route => route.fulfill({ json: [{ id: 1202, code: "REPORT", name: "리포트 알림", content: field === "numbered" ? "[*2*] 확인번호 [*6*]" : `#{이름} #{${field}}`, fallbackContent: field === "numbered" ? "대체 발송 없음" : "#{이름} #{link}", channel: "ALIMTALK", active: true, version: 1, variables: field === "numbered" ? ["[*2*]", "[*6*]"] : ["이름", field], variableBindings: field === "numbered" ? { "[*2*]": "FEEDBACK_PREVIEW", "[*6*]": "PARENT_CODE" } : { 이름: "STUDENT_NAME" }, alimtalkSendable: true, defaultChannelPolicy: "ALIMTALK_FIRST", purpose: "INFORMATIONAL", providerBinding: null }] }));
  const bodies: Record<string, unknown>[] = [];
  await page.route(/\/link-messages$/, route => {
    if (route.request().method() !== "POST") return route.fallback();
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ status: 503, json: { message: "접수 상태를 확인하지 못했습니다." } });
  });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "포털 리포트", exact: true }).click(); await page.getByRole("button", { name: "리포트 보내기", exact: true }).click();
  await page.getByLabel("리포트 안내 템플릿").selectOption("1202");
  await page.getByRole("button", { name: "리포트 발송 내용 확인" }).click();
  await page.getByRole("button", { name: "리포트 발송 접수" }).click();
  await expect(page.getByRole("alert")).toContainText("지금은 작업을 마칠 수 없어요");
  await page.getByRole("button", { name: "리포트 발송 접수" }).click();
  await expect.poll(() => bodies.length).toBe(2);
  expect(bodies[0]).toMatchObject({ templateId: 1202, channelPolicy: field !== "link" ? "ALIMTALK_ONLY" : "ALIMTALK_FIRST" });
  expect(bodies[1].idempotencyKey).toBe(bodies[0].idempotencyKey);
  await expect(page.getByText(/리포트 안내를 접수했습니다/)).toHaveCount(0);
});

test("100명 선택 경고는 발송을 막지 않고 캠퍼스 전체 수를 페이지 수로 추정하지 않는다", async ({ page }) => {
  const calls = await installMessages(page);
  const items = Array.from({ length: 100 }, (_, i) => ({ studentId: i + 1000, name: `예시학생${i}`, grade: "초5", status: "ACTIVE", primaryGuardianRelationId: i + 2000, primaryGuardianId: i + 3000, primaryGuardianName: null, primaryGuardianPhone: null, activeEnrollments: [], progressSummaries: [], feedbackStatus: "REQUIRED", latestMemo: null }));
  await page.route(/\/api\/v1\/students\?/, route => route.fulfill({ json: { items, page: 0, size: 100, totalElements: 150, totalPages: 2 } }));
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByLabel("제목", { exact: true }).fill("단체 안내"); await page.getByLabel("발송 내용", { exact: true }).fill("수업 안내입니다.");
  await page.getByLabel("대상 조건").selectOption("ALL");
  await page.getByRole("button", { name: "발송 내용 확인" }).click();
  await expect(page.getByText(/선택한 대상이/)).toHaveCount(0);
  await page.getByLabel("대상 조건").selectOption("STUDENT");
  const choices = page.getByRole("group", { name: "학생 선택" }).getByRole("checkbox");
  await expect(choices).toHaveCount(100);
  for (let i = 0; i < 99; i++) await choices.nth(i).check();
  await page.getByRole("button", { name: "발송 내용 확인" }).click();
  await expect(page.getByText(/선택한 대상이/)).toHaveCount(0);
  await choices.nth(99).check(); await page.getByRole("button", { name: "발송 내용 확인" }).click();
  await expect(page.getByText(/선택한 대상이 100명입니다/)).toBeVisible();
  await expect(page.getByRole("button", { name: "발송 접수", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "발송 접수", exact: true }).click();
  await expect.poll(() => calls.filter(call => call.path.endsWith("bulk")).length).toBe(1);
  expect(calls.find(call => call.path.endsWith("bulk"))?.body.recipients).toHaveLength(100);
});
