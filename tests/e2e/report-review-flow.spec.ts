import { mkdir } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";
import { installReportReviewMock } from "./support/report-review-fixture";

const shots = process.env.REPORT_REVIEW_SHOTS;
const heights: Record<number, number> = { 390: 844, 768: 1024, 1280: 720 };
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
async function capture(page: Page, name: string, fullPage = true) {
  if (!shots) return;
  await mkdir(shots, { recursive: true });
  await page.screenshot({ path: `${shots}/${name}.png`, fullPage, animations: "disabled" });
}
const phaseButton = (page: Page, name: string) => page.getByRole("group", { name: "리포트 유형" }).getByRole("button", { name, exact: true });
const chips = (page: Page) => page.getByTestId("report-progress-panel").getByRole("group", { name: "리포트 상태" });
async function expectCounts(page: Page, expected: Record<string, number>) {
  if (page.viewportSize()!.width <= 600) {
    const select = page.getByRole("combobox", { name: "리포트 상태" });
    await expect(select).toBeVisible();
    for (const [label, count] of Object.entries(expected)) await expect(select.getByRole("option", { name: `${label} ${count}명`, exact: true })).toHaveCount(1);
    return;
  }
  for (const [label, count] of Object.entries(expected)) await expect(chips(page).getByRole("button", { name: label, exact: false }).filter({ hasText: new RegExp(`^${label}${count}$`) })).toHaveCount(1);
}
async function openMiddleReport(page: Page, account: "관리자" | "Young 강사") {
  await page.goto("/feedback?view=report&semester=101&phase=MIDDLE&enrollment=51"); await loginAs(page, account);
  await expect(page.getByRole("tab", { name: "포털 리포트", exact: true })).toHaveAttribute("aria-selected", "true");
}

for (const width of [1280, 768, 390]) test(`${width}px 작성 현황은 서버 개수를 보여 주고 반 전체 초안을 서버 결과로 알린다`, async ({ page }) => {
  await page.setViewportSize({ width, height: heights[width] });
  const mock = await installReportReviewMock(page);
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await expect(page.getByRole("tab", { name: "작성 현황", exact: true })).toHaveAttribute("aria-selected", "true");
  await phaseButton(page, "학기 중").click();
  const panel = page.getByTestId("report-progress-panel");
  await expect.poll(() => mock.calls.filter(call => call.method === "GET" && call.path.endsWith("/portal-reports")).at(-1)?.query).toContain("phase=MIDDLE");
  await expect(panel.getByRole("listitem")).toHaveCount(7);
  await expectCounts(page, { 전체: 7, "작성 전": 3, "작성 중": 1, 반려됨: 1, "검토 요청됨": 1, "검토 완료": 0, 공개됨: 1 });
  const create = panel.getByRole("button", { name: "반 전체 초안 만들기" });
  await expect(create).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "담당학생03 학기 중 리포트 검토하기" })).toBeVisible();

  await panel.getByLabel("작성 현황 반").click();
  await page.getByRole("dialog", { name: "반 선택" }).getByText("토요 파이썬 10:00", { exact: true }).click();
  await expect(panel.getByRole("listitem")).toHaveCount(5);
  expect(mock.calls.filter(call => call.path.endsWith("/portal-reports")).at(-1)?.query).toContain("classId=3");
  await expectCounts(page, { 전체: 5, "작성 전": 2, 공개됨: 0 });
  if (width <= 600) await page.getByRole("combobox", { name: "리포트 상태" }).selectOption({ label: "작성 전 2명" });
  else await chips(page).getByRole("button", { name: /^작성 전/ }).click();
  await expect(panel.getByRole("listitem")).toHaveCount(2);
  if (width <= 600) await page.getByRole("combobox", { name: "리포트 상태" }).selectOption({ label: "전체 5명" });
  else await chips(page).getByRole("button", { name: /^전체/ }).click();
  for (const item of await panel.getByRole("listitem").all()) {
    const [name, button] = await Promise.all([item.locator("strong").boundingBox(), item.getByRole("button").boundingBox()]);
    expect(name!.x).toBeGreaterThanOrEqual(0); expect(button!.x + button!.width).toBeLessThanOrEqual(width);
    expect(button!.height).toBeGreaterThanOrEqual(width <= 900 ? 44 : 40);
  }
  expect(await noOverflow(page)).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture(page, `229-progress-${width}`);

  await create.click();
  const dialog = page.getByRole("dialog", { name: "토요 파이썬 10:00 학기 중 리포트 초안을 만들까요?" });
  await expect(dialog).toContainText("작성 전인 2명의 초안");
  await expect(dialog.getByRole("button", { name: "취소" })).toBeFocused();
  await dialog.getByRole("button", { name: "2명 초안 만들기" }).click();
  const result = panel.getByRole("status").filter({ hasText: "초안 2개를 만들었어요." });
  await expect(result).toContainText("이미 있던 리포트 3개는 그대로 뒀어요.");
  await expect(result).toBeFocused();
  expect(mock.calls.find(call => call.path.endsWith("/batch-drafts"))?.body).toEqual({ semesterId: 101, phase: "MIDDLE", classId: 3 });
  await expectCounts(page, { "작성 전": 0, "작성 중": 3 });
  await expect(create).toBeDisabled();
});

test("반 전체 초안이 거절되면 아무것도 만들지 않았다고 알리고 성공 표시를 하지 않는다", async ({ page }) => {
  await installReportReviewMock(page, { batchFailure: "PORTAL_REPORT_GOAL_PLAN_REQUIRED" });
  await page.goto("/feedback"); await loginAs(page, "Young 강사");
  const panel = page.getByTestId("report-progress-panel");
  await panel.getByLabel("작성 현황 반").click();
  await page.getByRole("dialog", { name: "반 선택" }).getByText("토요 파이썬 10:00", { exact: true }).click();
  await panel.getByRole("button", { name: "반 전체 초안 만들기" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "2명 초안 만들기" }).click();
  await expect(panel.getByRole("alert")).toContainText("수업 학기 학습 목표를 먼저 확정해 주세요.");
  await expect(panel.getByRole("status").filter({ hasText: "초안" })).toHaveCount(0);
  await expectCounts(page, { "작성 전": 2 });
});

for (const width of [1280, 768, 390]) {
  test(`${width}px에서 학생 목록만 스크롤해도 검색과 작성 위치가 유지된다`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: heights[width] });
    await installAuthMock(page, { manyFeedbackTargets: true });
    await installReportReviewMock(page);
    await page.goto("/feedback?view=report&phase=MIDDLE&enrollment=51");
    await loginAs(page, "관리자");
    const list = page.getByRole("region", { name: "학생 목록" });
    const search = page.getByLabel("피드백 대상 검색");
    const write = page.getByRole("button", { name: "작성하기", exact: true });
    await expect(write).toBeVisible();
    await expect(list.getByRole("button")).toHaveCount(12);
    const positions = () => Promise.all([search, write].map(control => control.evaluate(el => el.getBoundingClientRect().top)));
    const before = await positions();
    await list.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await expect.poll(() => list.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    expect(await positions()).toEqual(before);
    await expect(list.getByRole("button").last()).toBeInViewport({ ratio: 0.99 });
    await page.screenshot({ path: info.outputPath(`students-${width}.png`), animations: "disabled" });
    await list.getByRole("button", { name: /^담당학생12/ }).click();
    await expect(page).toHaveURL(/enrollment=62/);
  });
}

test("작성 현황에서 연 리포트는 강사가 검토를 요청하고 승인 필요 유형은 공개를 막는다", async ({ page }) => {
  const mock = await installReportReviewMock(page, { reviewRequired: ["MIDDLE"] });
  await page.goto("/feedback"); await loginAs(page, "Young 강사");
  await phaseButton(page, "학기 중").click();
  await page.getByRole("button", { name: "샘플학생01 학기 중 리포트 작성하기" }).click();
  await expect(page.getByRole("tab", { name: "포털 리포트", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(/view=report.*enrollment=51/);
  await page.getByRole("button", { name: "작성하기", exact: true }).click();
  const footer = page.locator("[data-report-footer]");
  await expect(footer.getByRole("button", { name: "승인", exact: true })).toHaveCount(0);
  await expect(footer.getByRole("button", { name: "반려", exact: true })).toHaveCount(0);
  await expect(footer.getByRole("button", { name: "포털에 공개" })).toBeDisabled();
  await expect(footer).toContainText("이 유형은 관리자 검토를 마친 뒤 공개할 수 있어요.");
  await footer.getByRole("button", { name: "검토 요청", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "검토를 요청했어요. 관리자가 승인하면 공개할 수 있어요." })).toBeVisible();
  await expect(page.locator("#report-editor-title").locator("..")).toContainText("검토 요청됨");
  await expect(footer.getByRole("button", { name: "검토 요청", exact: true })).toHaveCount(0);
  expect(mock.calls.find(call => call.path.endsWith("/submit"))?.body).toEqual({ expectedVersion: 0 });
  await page.getByText("상태 이력", { exact: true }).click();
  const history = page.getByRole("list", { name: "리포트 상태 이력" });
  await expect(history.getByRole("listitem").first()).toContainText("검토 요청");
  await expect(history.getByRole("listitem").first()).toContainText("Young");
});

test("관리자는 반려 사유를 적어야 반려할 수 있고 사유가 작성기와 이력에 보인다", async ({ page }) => {
  const mock = await installReportReviewMock(page, { reviewRequired: ["MIDDLE"] });
  mock.block.createdElsewhere("MIDDLE");
  Object.assign(mock.block.state.reports.MIDDLE!, { status: "SUBMITTED", version: 1, submittedAt: "2026-10-23T01:00:00Z" });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await phaseButton(page, "학기 중").click();
  await page.getByRole("button", { name: "샘플학생01 학기 중 리포트 검토하기" }).click();
  const footer = page.locator("[data-report-footer]");
  await expect(footer.getByRole("button", { name: "검토 요청", exact: true })).toHaveCount(0);
  await expect(footer.getByRole("button", { name: "승인", exact: true })).toBeEnabled();
  await footer.getByRole("button", { name: "반려", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "샘플학생01 학기 중 리포트 반려" });
  const reason = dialog.getByRole("textbox", { name: "반려 사유 *" });
  await expect(reason).toBeFocused();
  await expect(dialog.getByRole("button", { name: "반려하기" })).toBeDisabled();
  await reason.fill("   ");
  await expect(dialog.getByRole("button", { name: "반려하기" })).toBeDisabled();
  await reason.fill("출결 기간을 학기 시작일부터 다시 계산해 주세요.");
  await dialog.getByRole("button", { name: "반려하기" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "샘플학생01 학기 중 리포트를 반려했어요." })).toBeVisible();
  expect(mock.calls.find(call => call.path.endsWith("/review"))?.body).toEqual({ expectedVersion: 1, decision: "REQUEST_CHANGES", comment: "출결 기간을 학기 시작일부터 다시 계산해 주세요." });
  const notice = page.getByRole("region", { name: "반려 사유" });
  await expect(notice).toContainText("출결 기간을 학기 시작일부터 다시 계산해 주세요.");
  await expect(footer.getByRole("button", { name: "반려", exact: true })).toHaveCount(0);
  await expect(footer.getByRole("button", { name: "포털에 공개" })).toBeDisabled();
  await page.getByText("상태 이력", { exact: true }).click();
  const latest = page.getByRole("list", { name: "리포트 상태 이력" }).getByRole("listitem").first();
  await expect(latest).toContainText("반려");
  await expect(latest).toContainText("출결 기간을 학기 시작일부터 다시 계산해 주세요.");
});

test("반려된 리포트는 강사 작성기에 사유가 보이고 고쳐 저장한 뒤 다시 검토를 요청할 수 있다", async ({ page }) => {
  const mock = await installReportReviewMock(page);
  mock.block.createdElsewhere("BEGINNING");
  mock.block.rejected("BEGINNING", "첫 수업 관찰을 두 문장 이상으로 적어 주세요.");
  await page.goto("/feedback?view=report&semester=101&phase=BEGINNING&enrollment=51"); await loginAs(page, "Young 강사");
  await expect(page.getByRole("region", { name: "반려 사유" })).toContainText("첫 수업 관찰을 두 문장 이상으로 적어 주세요.");
  const footer = page.locator("[data-report-footer]");
  await expect(footer.getByRole("button", { name: "검토 요청", exact: true })).toHaveCount(0);
  await page.getByRole("textbox", { name: "첫 수업 관찰 내용" }).fill("첫 수업부터 질문을 많이 했어요. 반복문 예제를 스스로 바꿔 보았어요.");
  await footer.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "리포트를 저장했어요" })).toBeVisible();
  await expect(page.getByRole("region", { name: "마지막 검토 의견" })).toContainText("첫 수업 관찰을 두 문장 이상으로 적어 주세요.");
  await footer.getByRole("button", { name: "검토 요청", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "검토를 요청했어요." })).toBeVisible();
});

test("다른 관리자가 먼저 승인하면 승인은 반영하지 않고 최신 상태를 불러와 알린다", async ({ page }) => {
  const mock = await installReportReviewMock(page, { reviewRequired: ["MIDDLE"] });
  mock.block.createdElsewhere("MIDDLE");
  Object.assign(mock.block.state.reports.MIDDLE!, { status: "SUBMITTED", version: 1 });
  await openMiddleReport(page, "관리자");
  const footer = page.locator("[data-report-footer]");
  await expect(footer.getByRole("button", { name: "승인", exact: true })).toBeEnabled();
  Object.assign(mock.block.state.reports.MIDDLE!, { status: "REVIEWED", version: 2 });
  await footer.getByRole("button", { name: "승인", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "다른 곳에서 먼저 바뀐 리포트가 있어 처리하지 않았어요." })).toBeVisible();
  await expect(page.locator("#report-editor-title").locator("..")).toContainText("검토 완료");
  await expect(page.getByRole("status").filter({ hasText: "승인했어요" })).toHaveCount(0);
  await expect(footer.getByRole("button", { name: "승인", exact: true })).toHaveCount(0);
  await expect(footer.getByRole("button", { name: "반려", exact: true })).toBeEnabled();
  await expect(footer.getByRole("button", { name: "포털에 공개" })).toBeEnabled();
});

test("검토 요청 응답을 기다리는 동안 양식 작성기의 입력·저장·공개를 잠그고 응답 뒤 다시 연다", async ({ page }) => {
  const mock = await installReportReviewMock(page);
  mock.block.createdElsewhere("BEGINNING");
  await page.goto("/feedback?view=report&semester=101&phase=BEGINNING&enrollment=51"); await loginAs(page, "Young 강사");
  const footer = page.locator("[data-report-footer]");
  const input = page.getByRole("textbox", { name: "첫 수업 관찰 내용" });
  await expect(input).toBeEnabled();
  const release = mock.holdReview();
  await footer.getByRole("button", { name: "검토 요청", exact: true }).click();
  await expect(input).toBeDisabled();
  await expect(footer.getByRole("button", { name: "리포트 저장", exact: true })).toBeDisabled();
  await expect(footer.getByRole("button", { name: "포털에 공개" })).toBeDisabled();
  release();
  await expect(page.getByRole("status").filter({ hasText: "검토를 요청했어요." })).toBeVisible();
  await expect(input).toBeEnabled();
  await input.fill("응답 뒤에 적은 관찰");
  await expect(input).toHaveValue("응답 뒤에 적은 관찰");
  await expect(footer.getByRole("button", { name: "리포트 저장", exact: true })).toBeEnabled();
});

test("기존 세 칸 작성기도 승인 응답과 충돌 재조회가 끝날 때까지 입력을 잠근다", async ({ page }) => {
  const mock = await installReportReviewMock(page, { existing: { ENDING: "legacy" } });
  await page.goto("/feedback?view=report&semester=101&phase=ENDING&enrollment=51"); await loginAs(page, "관리자");
  const learning = page.getByRole("textbox", { name: "학습 (필수)" });
  await expect(learning).toHaveValue("기존 형식 학습");
  const release = mock.holdReview();
  // Another admin approved meanwhile, so the held answer is a 409 followed by a reload.
  Object.assign(mock.block.state.reports.ENDING!, { status: "REVIEWED", version: 2, content: { sections: { learning: "다른 관리자가 고친 학습", growth: "기존 형식 성장", nextGoal: "기존 형식 방향" }, attendanceReference: null, approvedWorkIds: [] } });
  await page.getByRole("button", { name: "승인", exact: true }).click();
  await expect(learning).toBeDisabled();
  await expect(page.getByRole("button", { name: "리포트 저장" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "포털에 공개" })).toBeDisabled();
  release();
  await expect(page.getByRole("alert").filter({ hasText: "다른 곳에서 먼저 바뀐 리포트가 있어 처리하지 않았어요." })).toBeVisible();
  await expect(learning).toBeEnabled();
  await expect(learning).toHaveValue("다른 관리자가 고친 학습");
});

test("작성 현황 반 필터는 전체 반으로 돌아와 다른 반을 고를 수 있다", async ({ page }) => {
  await installReportReviewMock(page);
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const panel = page.getByTestId("report-progress-panel");
  const select = panel.getByLabel("작성 현황 반");
  await expect(panel.getByRole("listitem")).toHaveCount(7);
  await select.click();
  await page.getByRole("dialog", { name: "반 선택" }).getByText("토요 파이썬 10:00", { exact: true }).click();
  await expect(panel.getByRole("listitem")).toHaveCount(5);
  await expectCounts(page, { 전체: 5 });
  await expect(select).toBeEnabled();
  await select.click();
  await page.getByRole("dialog", { name: "반 선택" }).getByText("전체 반", { exact: true }).click();
  await expect(panel.getByRole("listitem")).toHaveCount(7);
  await expectCounts(page, { 전체: 7 });
  await expect(select).toBeEnabled();
  await expect(select).toContainText("전체 반");
  await select.click();
  await page.getByRole("dialog", { name: "반 선택" }).getByText("평일 스크래치 기초반 오후 4시", { exact: true }).click();
  await expect(panel.getByRole("listitem")).toHaveCount(2);
  await expectCounts(page, { 전체: 2, "작성 전": 1, 공개됨: 1 });
});

test("반 전체 초안 응답을 받지 못하면 결과를 단정하지 않고 다시 불러온 개수로 확인하게 한다", async ({ page }) => {
  await installReportReviewMock(page, { batchAnswer: "lost" });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const panel = page.getByTestId("report-progress-panel");
  await panel.getByLabel("작성 현황 반").click();
  await page.getByRole("dialog", { name: "반 선택" }).getByText("토요 파이썬 10:00", { exact: true }).click();
  await expectCounts(page, { "작성 전": 2 });
  await panel.getByRole("button", { name: "반 전체 초안 만들기" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "2명 초안 만들기" }).click();
  await expect(panel.getByRole("alert")).toContainText("초안을 만들었는지 확인하지 못했어요. 작성 현황을 다시 불러왔어요.");
  await expect(panel.getByText("아무 초안도 만들지 않았어요")).toHaveCount(0);
  // The server committed the batch, and the reloaded counts show it.
  await expectCounts(page, { "작성 전": 0, "작성 중": 3 });
});

test("반 전체 초안 응답이 200이지만 읽을 수 없으면 만들지 않았다고 단정하지 않고 다시 불러온다", async ({ page }) => {
  await installReportReviewMock(page, { batchAnswer: "corrupt" });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const panel = page.getByTestId("report-progress-panel");
  await panel.getByLabel("작성 현황 반").click();
  await page.getByRole("dialog", { name: "반 선택" }).getByText("토요 파이썬 10:00", { exact: true }).click();
  await expectCounts(page, { "작성 전": 2 });
  await panel.getByRole("button", { name: "반 전체 초안 만들기" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "2명 초안 만들기" }).click();
  await expect(panel.getByRole("alert")).toContainText("초안을 만들었는지 확인하지 못했어요. 작성 현황을 다시 불러왔어요.");
  await expect(panel.getByText("아무 초안도 만들지 않았어요")).toHaveCount(0);
  await expectCounts(page, { "작성 전": 0, "작성 중": 3 });
});

test("반 전체 초안 응답을 잃고 다시 불러오기도 실패하면 이전 개수를 숨기고 확인하지 못했다고 알린다", async ({ page }) => {
  await installReportReviewMock(page, { batchAnswer: "lost", progressFailsAfterBatch: true });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const panel = page.getByTestId("report-progress-panel");
  await panel.getByLabel("작성 현황 반").click();
  await page.getByRole("dialog", { name: "반 선택" }).getByText("토요 파이썬 10:00", { exact: true }).click();
  await expectCounts(page, { "작성 전": 2 });
  await panel.getByRole("button", { name: "반 전체 초안 만들기" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "2명 초안 만들기" }).click();
  await expect(panel.getByRole("alert").filter({ hasText: "초안을 만들었는지" })).toContainText("작성 현황도 불러오지 못했어요. 잠시 뒤 목록을 새로고침해 확인해 주세요.");
  await expect(panel.getByText("작성 현황을 다시 불러왔어요")).toHaveCount(0);
  await expect(chips(page)).toHaveCount(0);
  await expect(panel.getByRole("listitem")).toHaveCount(0);
});

test("검색으로 다른 학생만 남긴 뒤 뒤로 가도 주소의 학생 리포트를 연다", async ({ page }) => {
  await installAuthMock(page, { manyFeedbackTargets: true });
  const mock = await installReportReviewMock(page);
  await page.goto("/feedback?view=progress&phase=MIDDLE"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "샘플학생01 학기 중 리포트 작성하기" }).click();
  await expect(page).toHaveURL(/view=report.*enrollment=51|enrollment=51.*view=report/);
  await expect(page.getByRole("heading", { name: "샘플학생01 · 학기 중 리포트" })).toBeVisible();
  // Tab changes are ignored while the report is still loading.
  await expect(page.getByTestId("feedback-page")).toHaveAttribute("aria-busy", "false");
  await page.getByRole("tab", { name: "지난 피드백", exact: true }).click();
  await expect(page.getByRole("tab", { name: "지난 피드백", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(/view=feedback/);
  await page.getByLabel("피드백 대상 검색").fill("담당학생02");
  const list = page.getByRole("complementary", { name: "피드백 대상" });
  await expect(list.getByRole("button", { name: /^샘플학생01/ })).toHaveCount(0);
  await expect(list.getByRole("button", { name: /^담당학생02/ })).toBeVisible();
  const before = mock.block.calls.length;
  await page.goBack();
  await expect(page).toHaveURL(/enrollment=51/);
  await expect(page.getByRole("tab", { name: "포털 리포트", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "샘플학생01 · 학기 중 리포트" })).toBeVisible();
  await expect(page.getByLabel("피드백 대상 검색")).toHaveValue("");
  await expect(list.getByRole("button", { pressed: true })).toContainText("샘플학생01");
  const reads = mock.block.calls.slice(before).filter(call => call.method === "GET" && /\/phases\/MIDDLE$/.test(call.path));
  expect(reads.length).toBeGreaterThan(0);
  expect(reads.every(call => call.path.includes("/enrollments/51/"))).toBe(true);
});

test("설정 충돌 뒤 최신 설정도 못 읽으면 저장을 막고 다시 불러오기를 제공한다", async ({ page }) => {
  await installReportReviewMock(page, { policyConflictOnce: true, policyReloadFailures: 1 });
  await page.goto("/settings?tab=report-review"); await loginAs(page, "관리자");
  const panel = page.getByRole("region", { name: "리포트 유형별 관리자 승인" });
  const middle = panel.getByRole("checkbox", { name: /학기 중 리포트/ });
  await middle.check();
  await panel.getByRole("button", { name: "검토 설정 저장" }).click();
  await expect(panel.getByRole("alert")).toContainText("최신 설정도 불러오지 못했어요.");
  await expect(panel.getByRole("alert")).not.toContainText("최신 설정을 불러왔어요");
  await expect(middle).toBeDisabled();
  await expect(panel.getByRole("button", { name: "검토 설정 저장" })).toHaveCount(0);
  await panel.getByRole("button", { name: "최신 설정 다시 불러오기" }).click();
  await expect(panel.getByRole("checkbox", { name: /학기 마무리 리포트/ })).toBeChecked();
  await expect(middle).toBeEnabled();
  await expect(middle).not.toBeChecked();
  await expect(panel).toContainText("마지막 변경 다른 관리자");
  await expect(panel.getByRole("button", { name: "검토 설정 저장" })).toBeDisabled();
});

test("작성 현황에서 연 뒤 유형과 학생을 바꾸면 주소가 따라가 새로고침과 뒤로 가기가 지금 화면을 복원한다", async ({ page }) => {
  await installAuthMock(page, { manyFeedbackTargets: true });
  await installReportReviewMock(page);
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await phaseButton(page, "학기 중").click();
  await expect(page).toHaveURL(/phase=MIDDLE/);
  await page.getByRole("button", { name: "샘플학생01 학기 중 리포트 작성하기" }).click();
  await expect(page).toHaveURL(/view=report/);
  await expect(page).toHaveURL(/enrollment=51/);
  const list = page.getByRole("complementary", { name: "피드백 대상" });
  await list.getByRole("button", { name: /^담당학생02/ }).click();
  await expect(page).toHaveURL(/enrollment=52/);
  await phaseButton(page, "학기 마무리").click();
  await expect(page).toHaveURL(/phase=ENDING/);
  await page.reload();
  await expect(page.getByRole("tab", { name: "포털 리포트", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(list.getByRole("button", { pressed: true })).toContainText("담당학생02");
  await expect(phaseButton(page, "학기 마무리")).toHaveAttribute("aria-pressed", "true");
  await page.goBack();
  await expect(page.getByRole("tab", { name: "작성 현황", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(phaseButton(page, "학기 중")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("report-progress-panel").getByRole("listitem")).toHaveCount(7);
});

test("작성 현황과 리포트 안내 탭은 같은 학생의 리포트 상태를 같은 이름과 색으로 보여 준다", async ({ page }) => {
  await installReportReviewMock(page);
  await page.goto("/feedback?view=progress&phase=MIDDLE"); await loginAs(page, "관리자");
  const progress = page.getByTestId("report-progress-panel");
  await expect(progress.getByRole("listitem")).toHaveCount(7);
  await expectCounts(page, { "작성 전": 3, 반려됨: 1, "검토 요청됨": 1, 공개됨: 1 });
  const expected = { 샘플학생01: "작성 전", 담당학생03: "검토 요청됨", 담당학생04: "반려됨", 담당학생06: "공개됨" };
  const badges: Record<string, { text: string; tone: string | null }> = {};
  for (const name of Object.keys(expected)) {
    const badge = progress.getByRole("listitem").filter({ hasText: name }).locator("[data-tone]").first();
    badges[name] = { text: (await badge.textContent())!.trim(), tone: await badge.getAttribute("data-tone") };
  }
  await page.getByRole("tab", { name: "리포트 안내", exact: true }).click();
  for (const [name, label] of Object.entries(expected)) {
    expect(badges[name].text).toBe(label);
    const badge = page.getByRole("listitem").filter({ hasText: name }).locator("[data-tone]").first();
    await expect(badge).toHaveText(label);
    await expect(badge).toHaveAttribute("data-tone", badges[name].tone!);
  }
});

test("관리자는 캠퍼스 설정에서 유형별 승인 필요를 저장하고 동시 변경은 최신 설정으로 알린다", async ({ page }) => {
  const mock = await installReportReviewMock(page, { policyConflictOnce: true });
  await page.goto("/settings?tab=report-review"); await loginAs(page, "관리자");
  const panel = page.getByRole("region", { name: "리포트 유형별 관리자 승인" });
  const middle = panel.getByRole("checkbox", { name: /학기 중 리포트/ });
  await expect(middle).not.toBeChecked();
  await middle.check();
  await panel.getByRole("button", { name: "검토 설정 저장" }).click();
  await expect(panel.getByRole("alert")).toContainText("다른 관리자가 먼저 바꾼 설정이 있어 저장하지 않았어요.");
  await expect(panel.getByRole("checkbox", { name: /학기 마무리 리포트/ })).toBeChecked();
  await expect(middle).not.toBeChecked();
  await expect(panel).toContainText("마지막 변경 다른 관리자");
  await middle.check();
  await panel.getByRole("button", { name: "검토 설정 저장" }).click();
  await expect(panel.getByRole("status")).toContainText("검토 설정을 저장했어요.");
  expect(mock.calls.filter(call => call.method === "PUT").at(-1)?.body).toEqual({ version: 1, phases: [{ phase: "BEGINNING", reviewRequired: false }, { phase: "MIDDLE", reviewRequired: true }, { phase: "ENDING", reviewRequired: true }] });
  await expect(panel.getByRole("button", { name: "검토 설정 저장" })).toBeDisabled();
});

test("강사와 직원에게는 검토 설정과 승인 버튼이 없고 권한 없는 주소는 기본 화면으로 돌아간다", async ({ page }) => {
  const mock = await installReportReviewMock(page);
  mock.block.createdElsewhere("MIDDLE");
  Object.assign(mock.block.state.reports.MIDDLE!, { status: "SUBMITTED", version: 1 });
  await openMiddleReport(page, "Young 강사");
  const footer = page.locator("[data-report-footer]");
  await expect(footer.getByRole("button", { name: "리포트 저장", exact: true })).toBeVisible();
  await expect(footer.getByRole("button", { name: /^(승인|반려|검토 요청)$/ })).toHaveCount(0);
  await page.goto("/settings?tab=report-review");
  await expect(page).not.toHaveURL(/\/settings/);
  await expect(page.getByRole("region", { name: "리포트 유형별 관리자 승인" })).toHaveCount(0);
});

test("직원은 작성 현황과 검토 화면에 들어오지 못한다", async ({ page }) => {
  const mock = await installReportReviewMock(page);
  await page.goto("/feedback?view=progress"); await loginWithCredentials(page, "staff");
  await expect(page).not.toHaveURL(/\/feedback/);
  await expect(page.getByTestId("report-progress-panel")).toHaveCount(0);
  expect(mock.calls.filter(call => call.path.includes("/portal-reports"))).toHaveLength(0);
});

for (const width of [1280, 768, 390]) test(`${width}px 검토 버튼은 저장 버튼과 같은 줄에 놓이고 반려 사유와 설정이 화면 안에 보인다`, async ({ page }) => {
  await page.setViewportSize({ width, height: heights[width] });
  const mock = await installReportReviewMock(page, { reviewRequired: ["MIDDLE"] });
  mock.block.createdElsewhere("MIDDLE");
  Object.assign(mock.block.state.reports.MIDDLE!, { status: "SUBMITTED", version: 1 });
  await openMiddleReport(page, "관리자");
  const footer = page.locator("[data-report-footer]");
  const [save, approve, reject] = await Promise.all(["리포트 저장", "승인", "반려"].map(name => footer.getByRole("button", { name, exact: true }).boundingBox()));
  for (const box of [approve!, reject!]) {
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.height).toBeGreaterThanOrEqual(width < 600 ? 44 : 36);
  }
  // 줄이 바뀌더라도 같은 줄에 놓인 버튼은 위쪽이 맞는다.
  if (Math.abs(approve!.y - save!.y) < save!.height) expect(Math.abs(approve!.y - save!.y)).toBeLessThan(2);
  await footer.getByRole("button", { name: "반려", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "샘플학생01 학기 중 리포트 반려" });
  await dialog.getByRole("textbox", { name: "반려 사유 *" }).fill("목표별 도달의 근거 문장을 보호자가 이해하기 쉬운 말로 바꿔 주세요.");
  const box = await dialog.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  await capture(page, `229-reject-dialog-${width}`, false);
  await dialog.getByRole("button", { name: "반려하기" }).click();
  await expect(page.getByRole("region", { name: "반려 사유" })).toBeVisible();
  await page.getByText("상태 이력", { exact: true }).click();
  await expect(page.getByRole("list", { name: "리포트 상태 이력" }).getByRole("listitem")).toHaveCount(2);
  expect(await noOverflow(page)).toBe(true);
  await page.addStyleTag({ content: "[data-report-footer] { position: static !important; }" });
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture(page, `229-editor-rejected-${width}`);

  await page.goto("/settings?tab=report-review");
  const panel = page.getByRole("region", { name: "리포트 유형별 관리자 승인" });
  await expect(panel.getByRole("checkbox", { name: /학기 중 리포트/ })).toBeChecked();
  for (const item of await panel.getByRole("checkbox").all()) { const b = await item.boundingBox(); expect(b!.x).toBeGreaterThanOrEqual(0); }
  expect(await noOverflow(page)).toBe(true);
  await capture(page, `229-review-policy-${width}`);
});

for (const width of [390, 768, 1280]) test(`${width}px 반 검색은 선생님과 생략된 학생을 찾고 키보드로 선택한다`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: heights[width] });
  await installReportReviewMock(page);
  await page.route("**/academic/classes?*", route => route.fulfill({ json: [
    { id: 3, semesterId: 101, courseId: 71, learningStageId: 91, name: "토요 파이썬", instructorId: 2, dayOfWeek: "SATURDAY", startTime: "10:00:00", room: null, version: 3 },
  ] }));
  await page.goto("/feedback");
  await loginAs(page, "관리자");
  const trigger = page.getByLabel("작성 현황 반");
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "반 선택" });
  const search = dialog.getByLabel("반 검색");
  await expect(search).toBeFocused();
  await expect(dialog).toContainText("토요일");
  await expect(dialog).toContainText("외 2명");
  await expect(dialog).not.toContainText("담당학생07");
  await expect(dialog).toContainText("Young 선생님");
  await expect.poll(() => dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().bottom <= innerHeight)).toBe(true);
  await page.screenshot({ path: info.outputPath("picker.png"), animations: "disabled" });
  await search.fill("없는반");
  await expect(dialog.getByRole("status")).toBeVisible();
  await search.fill("young");
  await expect(dialog).toContainText("토요 파이썬");
  await search.fill("담당학생07");
  await expect(dialog).toContainText("담당학생07");
  await search.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(trigger).toContainText("토요 파이썬");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toContainText("토요 파이썬");
});
