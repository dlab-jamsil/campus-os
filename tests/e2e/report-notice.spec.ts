import { mkdir } from "node:fs/promises";
import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";
import { installReportNoticeMock } from "./support/report-notice-fixture";
import type { Page } from "@playwright/test";

const shots = process.env.REPORT_NOTICE_SHOTS;
const heights: Record<number, number> = { 390: 844, 768: 1024, 1280: 720 };
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
async function capture(page: Page, name: string) {
  if (!shots) return;
  await mkdir(shots, { recursive: true });
  await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}
async function openNotices(page: Page) {
  await page.getByRole("tab", { name: "리포트 안내", exact: true }).click();
  await page.getByRole("button", { name: "학기 중", exact: true }).click();
  return page.getByTestId("report-notice-panel");
}

for (const width of [1280, 768, 390]) test(`${width}px 반 전체 리포트 안내는 받을 보호자 수와 예시를 확인한 뒤 대상별 결과를 보여 준다`, async ({ page }) => {
  await page.setViewportSize({ width, height: heights[width] });
  const mock = await installReportNoticeMock(page);
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const panel = await openNotices(page);
  await expect(panel.getByRole("listitem")).toHaveCount(7);
  expect(mock.calls.filter(call => call.method === "GET" && call.path.endsWith("/portal-reports")).at(-1)?.query).toContain("phase=MIDDLE");
  const send = panel.getByRole("button", { name: "반 전체에 안내 보내기" });
  await expect(send).toBeDisabled();
  await expect(panel).toContainText("반을 고르면 그 반 보호자에게 한 번에 보낼 수 있어요.");
  await panel.getByLabel("리포트 안내 반").selectOption({ label: "토요 파이썬 10:00" });
  await expect(panel.getByRole("listitem")).toHaveCount(5);
  await expect(panel.getByRole("group", { name: "안내 상태" })).toContainText("안내 전3");
  await expect(panel.getByRole("group", { name: "안내 상태" })).toContainText("발송 실패1");
  await expect(panel.getByRole("button", { name: "샘플학생04 리포트 안내 다시 보내기" })).toBeVisible();
  const sent = panel.getByRole("listitem").filter({ hasText: "샘플학생02" });
  await expect(sent).toContainText("안내 완료");
  await expect(sent.getByRole("button", { name: "샘플학생02 리포트 안내 다시 보내기" })).toBeVisible();
  await expect(panel.getByRole("listitem").filter({ hasText: "샘플학생03" }).getByRole("button")).toHaveCount(0);
  // 학생 이름과 행 작업이 같은 화면 너비 안에 함께 보인다.
  for (const item of await panel.getByRole("listitem").all()) {
    const action = item.getByRole("button");
    if (!await action.count()) continue;
    const [name, button] = await Promise.all([item.locator("strong").boundingBox(), action.boundingBox()]);
    expect(name!.x).toBeGreaterThanOrEqual(0); expect(button!.x + button!.width).toBeLessThanOrEqual(width);
    expect(button!.height).toBeGreaterThanOrEqual(width <= 900 ? 44 : 40);
  }
  expect(await noOverflow(page)).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture(page, `223-notice-list-${width}`);

  await send.click();
  const dialog = page.getByRole("dialog", { name: "토요 파이썬 10:00 학기 중 리포트 안내" });
  await expect(dialog).toContainText("받는 보호자3명");
  await expect(dialog).toContainText("이미 안내1명 · 건너뜀");
  await expect(dialog).toContainText("공개 전1명 · 건너뜀");
  await expect(dialog).toContainText("샘플학생01, 샘플학생04, 샘플학생07");
  await expect(dialog).toContainText("샘플학생01 학생의 2026 가을학기 학습 리포트가 공개되었습니다.");
  await expect(dialog).not.toContainText("이번 시기 학습");
  await expect(dialog.getByRole("button", { name: "취소" })).toBeFocused();
  const box = await dialog.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  await capture(page, `223-notice-confirm-${width}`);
  await dialog.getByRole("button", { name: "3명에게 보내기" }).click();

  const result = dialog.getByRole("status", { name: "리포트 안내 결과" });
  await expect(result).toContainText("일부 보호자에게 보내지 못했어요");
  await expect(result).toBeFocused();
  // 접수·건너뜀·실패를 학생마다 한 줄씩, 서버가 돌려준 안내 상태 그대로 보여 준다.
  const outcomes = result.getByRole("list", { name: "학생별 결과" }).getByRole("listitem");
  await expect(outcomes).toHaveCount(5);
  await expect(outcomes.filter({ hasText: "샘플학생01" })).toContainText("발송 중");
  await expect(outcomes.filter({ hasText: "샘플학생02" })).toContainText("이미 안내");
  await expect(outcomes.filter({ hasText: "샘플학생03" })).toContainText("공개 전");
  await expect(outcomes.filter({ hasText: "샘플학생04" })).toContainText("발송 실패");
  await expect(outcomes.filter({ hasText: "샘플학생04" })).toContainText("대표 보호자 연락처가 없거나 수신을 거부했어요.");
  await expect(outcomes.filter({ hasText: "샘플학생07" })).toContainText("이 학생만 학생별 보내기로 다시 보내 주세요.");
  await expect(result).toContainText("발송 중인 안내는 차례로 보내져요.");
  await expect(result).toContainText("보내지 못함2명");
  await expect(page.getByRole("status").filter({ hasText: "리포트 안내를 보냈" })).toHaveCount(0);
  const batch = mock.calls.filter(call => call.path.endsWith("/link-messages/batch"));
  expect(batch).toHaveLength(1);
  expect(batch[0].body).toMatchObject({ semesterId: 101, phase: "MIDDLE", classId: 3, linkExpiresAt: null, templateId: null, channelPolicy: null });
  expect(String(batch[0].body?.idempotencyKey)).toMatch(/^[A-Za-z0-9._:-]{1,60}$/);
  await capture(page, `223-notice-result-${width}`);
  await dialog.getByRole("button", { name: "닫기", exact: true }).last().click();
  await expect(panel.getByRole("listitem").filter({ hasText: "샘플학생01" })).toContainText("발송 중");
  await expect(panel.getByRole("listitem").filter({ hasText: "샘플학생04" })).toContainText("발송 실패");
});

test("학생 한 명에게 보내기는 고른 유형의 리포트 경로를 쓰고 목록 상태를 다시 읽는다", async ({ page }) => {
  const mock = await installReportNoticeMock(page);
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const panel = await openNotices(page);
  await panel.getByRole("button", { name: "샘플학생06 리포트 안내 보내기" }).click();
  const dialog = page.getByRole("dialog", { name: "샘플학생06 리포트 보내기" });
  await expect(dialog.getByLabel("수신 보호자")).toHaveValue("31");
  await dialog.getByRole("button", { name: "리포트 발송 내용 확인" }).click();
  await dialog.getByRole("button", { name: "리포트 발송 접수" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "리포트 안내를 접수했습니다" })).toBeVisible();
  const post = mock.calls.find(call => call.method === "POST" && call.path.includes("/link-messages") && !call.path.endsWith("/batch"));
  expect(post?.path).toBe("/api/v1/portal-reports/enrollments/56/semesters/101/phases/MIDDLE/link-messages");
  await page.keyboard.press("Escape");
  await expect(panel.getByRole("listitem").filter({ hasText: "샘플학생06" })).toContainText("발송 중");
});

test("학생 한 명에게 보내기가 학습 내용 미리보기 템플릿으로 거절되면 이유를 알리고 목록 상태를 바꾸지 않는다", async ({ page }) => {
  await installReportNoticeMock(page, { singleRejectCode: "MESSAGE_REPORT_PREVIEW_NOT_ALLOWED" });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const panel = await openNotices(page);
  await panel.getByRole("button", { name: "샘플학생06 리포트 안내 보내기" }).click();
  const dialog = page.getByRole("dialog", { name: "샘플학생06 리포트 보내기" });
  await dialog.getByRole("button", { name: "리포트 발송 내용 확인" }).click();
  await dialog.getByRole("button", { name: "리포트 발송 접수" }).click();
  await expect(dialog.getByRole("alert")).toContainText("학습 내용 미리보기를 연결한 템플릿은 리포트 안내에 쓸 수 없어요.");
  await expect(dialog.getByRole("status").filter({ hasText: "리포트 안내를 접수했습니다" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(panel.getByRole("listitem").filter({ hasText: "샘플학생06" })).toContainText("안내 전");
});

test("결과를 받지 못한 반 전체 보내기는 같은 요청 키로 다시 보내고 성공으로 표시하지 않는다", async ({ page }) => {
  const mock = await installReportNoticeMock(page, { batchNetworkFailureOnce: true });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const panel = await openNotices(page);
  await panel.getByLabel("리포트 안내 반").selectOption({ label: "토요 파이썬 10:00" });
  await panel.getByRole("button", { name: "반 전체에 안내 보내기" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "3명에게 보내기" }).click();
  await expect(dialog.getByRole("alert")).toContainText("이미 접수된 보호자에게 두 번 가지 않아요");
  await expect(dialog.getByRole("status", { name: "리포트 안내 결과" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "다시 보내기" }).click();
  await expect(dialog.getByRole("status", { name: "리포트 안내 결과" })).toContainText("접수");
  const keys = mock.calls.filter(call => call.path.endsWith("/link-messages/batch")).map(call => call.body?.idempotencyKey);
  expect(keys).toHaveLength(2); expect(keys[0]).toBe(keys[1]);
});

test("서버가 처리한 뒤 응답이 끊긴 반 전체 보내기는 같은 키로 다시 읽고 학생별 실제 안내 상태를 보여 준다", async ({ page }) => {
  const mock = await installReportNoticeMock(page, { batchLostAfterProcessingOnce: true });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const panel = await openNotices(page);
  await panel.getByLabel("리포트 안내 반").selectOption({ label: "토요 파이썬 10:00" });
  await panel.getByRole("button", { name: "반 전체에 안내 보내기" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "3명에게 보내기" }).click();
  await expect(dialog.getByRole("alert")).toContainText("연결하지 못했어요.");
  await dialog.getByRole("button", { name: "다시 보내기" }).click();
  const result = dialog.getByRole("status", { name: "리포트 안내 결과" });
  const first = result.getByRole("list", { name: "학생별 결과" }).getByRole("listitem").filter({ hasText: "샘플학생01" });
  // 같은 키 재시도는 QUEUED로 돌아와도 이미 실패한 안내를 "발송 중"이나 접수로 세지 않는다.
  await expect(first).toContainText("발송 실패");
  await expect(first).toContainText("통신사에서 수신을 거부했어요.");
  await expect(first).not.toContainText("발송 중");
  await expect(result).toContainText("보내지 못했어요");
  await expect(result).toContainText("접수0명");
  await expect(result).toContainText("보내지 못함3명");
  await expect(result).not.toContainText("차례로 보내져요");
  const keys = mock.calls.filter(call => call.path.endsWith("/link-messages/batch")).map(call => call.body?.idempotencyKey);
  expect(keys).toHaveLength(2); expect(keys[0]).toBe(keys[1]);
});

for (const width of [1280, 390]) test(`${width}px 응답이 끊긴 뒤 결과를 알 수 없는 안내는 실패로 세지 않고 다시 보내지 말라고 안내한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: heights[width] });
  await installReportNoticeMock(page, { batchLostAfterProcessingOnce: "UNKNOWN" });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const panel = await openNotices(page);
  await panel.getByLabel("리포트 안내 반").selectOption({ label: "토요 파이썬 10:00" });
  await panel.getByRole("button", { name: "반 전체에 안내 보내기" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "3명에게 보내기" }).click();
  await dialog.getByRole("button", { name: "다시 보내기" }).click();
  const result = dialog.getByRole("status", { name: "리포트 안내 결과" });
  const first = result.getByRole("list", { name: "학생별 결과" }).getByRole("listitem").filter({ hasText: "샘플학생01" });
  await expect(first).toContainText("확인 필요");
  await expect(first).toContainText("다시 보내지 말고");
  // 04·07은 확정 실패, 01은 확인 필요. 실패 수에 01을 넣지 않고 제목도 혼합 결과로 쓴다.
  await expect(result).toContainText("일부 보호자에게 보내지 못했어요");
  await expect(result).toContainText("보내지 못함2명");
  await expect(result).toContainText("확인 필요1명");
  await expect(result).toContainText("접수0명");
  const counts = await result.getByRole("listitem").filter({ hasText: /^(접수|이미 안내|공개 전|보내지 못함|확인 필요)/ }).evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().right));
  expect(counts.every(right => right <= width)).toBe(true);
  expect(await noOverflow(page)).toBe(true);
  await capture(page, `223-notice-unknown-${width}`);
});

test("다시 보낸 안내가 실패한 학생은 발송 실패 필터에 나오고 반 전체 보내기에서는 건너뛴다", async ({ page }) => {
  const mock = await installReportNoticeMock(page, { resentFailure: true });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const panel = await openNotices(page);
  await panel.getByLabel("리포트 안내 반").selectOption({ label: "토요 파이썬 10:00" });
  await panel.getByRole("group", { name: "안내 상태" }).getByRole("button", { name: /발송 실패/ }).click();
  await expect(panel.getByRole("listitem")).toHaveCount(2);
  await expect(panel.getByRole("listitem").filter({ hasText: "샘플학생02" })).toContainText("발송 실패");
  await expect(panel.getByRole("listitem").filter({ hasText: "샘플학생04" })).toContainText("발송 실패");
  await panel.getByRole("button", { name: "반 전체에 안내 보내기" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("받는 보호자3명");
  await expect(dialog).toContainText("이미 안내1명 · 건너뜀");
  await expect(dialog).not.toContainText("샘플학생02");
  await dialog.getByRole("button", { name: "3명에게 보내기" }).click();
  await expect(dialog.getByRole("list", { name: "학생별 결과" }).getByRole("listitem").filter({ hasText: "샘플학생02" })).toContainText("이미 안내");
  expect(mock.calls.filter(call => call.path.endsWith("/link-messages/batch"))).toHaveLength(1);
});

test("목록을 끝까지 읽지 못하면 반 전체 보내기를 막고 이유를 알린다", async ({ page }) => {
  const mock = await installReportNoticeMock(page, { total: 250 });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const panel = await openNotices(page);
  await panel.getByLabel("리포트 안내 반").selectOption({ label: "토요 파이썬 10:00" });
  await expect(panel.getByRole("alert")).toContainText("목록을 모두 불러오지 못했어요.");
  await expect(panel.getByRole("button", { name: "반 전체에 안내 보내기" })).toBeDisabled();
  await expect(panel.getByRole("button", { name: "샘플학생01 리포트 안내 보내기" })).toBeEnabled();
  expect(mock.calls.some(call => call.path.endsWith("/link-messages/batch"))).toBe(false);
});

test("반 전체 보내기 거절은 이유를 알리고 결과를 만들지 않는다", async ({ page }) => {
  await installReportNoticeMock(page, { batchStatus: 422 });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const panel = await openNotices(page);
  await panel.getByLabel("리포트 안내 반").selectOption({ label: "토요 파이썬 10:00" });
  await panel.getByRole("button", { name: "반 전체에 안내 보내기" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "3명에게 보내기" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("한 번에 100명까지 보낼 수 있어요.");
});

test("담당 강사는 새 링크 만료 일시 없이 유효한 링크가 있는 보호자에게만 보낸다", async ({ page }) => {
  const mock = await installReportNoticeMock(page);
  await page.goto("/feedback"); await loginWithCredentials(page, "young");
  const panel = await openNotices(page);
  await panel.getByLabel("리포트 안내 반").selectOption({ label: "평일 스크래치 기초반 오후 4시" });
  await panel.getByRole("button", { name: "반 전체에 안내 보내기" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("새 링크 만료 일시 (선택)")).toHaveCount(0);
  await expect(dialog).toContainText("관리자에게 새 링크 발급을 요청해 주세요.");
  await dialog.getByRole("button", { name: "1명에게 보내기" }).click();
  await expect(dialog.getByRole("status", { name: "리포트 안내 결과" })).toContainText("리포트 안내를 접수했어요");
  expect(mock.calls.find(call => call.path.endsWith("/batch"))?.body).toMatchObject({ classId: 4, linkExpiresAt: null });
});

for (const width of [1280, 768, 390]) test(`${width}px 지난 학기 피드백은 작성·발송 없이 본문과 작성 강사를 읽는다`, async ({ page }) => {
  await page.setViewportSize({ width, height: heights[width] });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await expect(page.getByRole("tab", { name: "지난 학기 피드백" })).toHaveAttribute("aria-selected", "true");
  const detail = page.getByRole("article", { name: "피드백 상세" });
  await expect(detail).toContainText("학기 초 적응 상태를 기록한 초안입니다.");
  await expect(detail).toContainText("보호자에게 보내지 않은 초안이에요.");
  await expect(detail).toContainText("Young");
  for (const name of ["피드백 편집", "피드백 작성", "임시저장", "보호자에게 전송"]) await expect(page.getByRole("button", { name })).toHaveCount(0);
  await expect(page.getByTestId("feedback-workspace").locator("textarea")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "제외와 검토" })).toBeVisible();
  expect(await noOverflow(page)).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture(page, `223-history-${width}`);
});

test("열려 있던 강사 피드백 창이 410을 받으면 리포트 안내로 바뀌었다고 알린다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page);
  await page.route("**/api/v1/feedback/enrollments/51/phases/BEGINNING/draft?*", route => route.fulfill({ status: 410, json: { code: "FEEDBACK_SMS_RETIRED", message: "retired" } }));
  await page.goto("/"); await loginAs(page, "Young 강사");
  await page.getByRole("tab", { name: /담당 학생 피드백/ }).click();
  await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
  const dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" });
  await dialog.getByLabel("피드백 내용").fill("이전 화면에서 작성한 내용");
  await dialog.getByRole("button", { name: "임시저장" }).click();
  await expect(dialog.getByRole("alert")).toContainText("학기 피드백 문자는 학기별 리포트로 바뀌었어요.");
  await expect(dialog.getByLabel("피드백 내용")).toHaveValue("이전 화면에서 작성한 내용");
});

test("학습 내용 미리보기를 연결한 템플릿은 리포트 보내기에서 고를 수 없다", async ({ page }) => {
  const template = (id: number, name: string, field: string) => ({ id, code: `R${id}`, name, content: "#{이름} #{link}", fallbackContent: "#{이름} #{link}", channel: "ALIMTALK", active: true, version: 1, variables: ["이름", "link"], variableBindings: { 이름: field }, alimtalkSendable: true, defaultChannelPolicy: "ALIMTALK_FIRST", purpose: "INFORMATIONAL", providerBinding: null });
  await installReportNoticeMock(page, { templates: [template(1301, "리포트 준비 안내", "STUDENT_NAME"), template(1302, "이전 학습 미리보기 안내", "FEEDBACK_PREVIEW")] });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const panel = await openNotices(page);
  await panel.getByRole("button", { name: "샘플학생06 리포트 안내 보내기" }).click();
  const select = page.getByRole("dialog").getByLabel("리포트 안내 템플릿");
  await expect(select.locator("option", { hasText: "리포트 준비 안내" })).toHaveCount(1);
  await expect(select.locator("option", { hasText: "이전 학습 미리보기 안내" })).toHaveCount(0);
  await expect(page.getByRole("dialog")).not.toContainText("이번 시기 학습");
});
