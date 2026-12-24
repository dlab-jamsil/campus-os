import { installPortalReportMock, openLegacyReport } from "./support/portal-report-fixture";
import { mkdir } from "node:fs/promises";
import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

for (const width of [1280, 768, 390]) {
  test(`${width}px 포털 리포트는 세 구획 저장 후 문자 없이 공개한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    const mock = await installPortalReportMock(page);
    await page.goto("/feedback"); await loginAs(page, "관리자");
    await page.getByRole("button", { name: "포털 리포트", exact: true }).click(); await openLegacyReport(page);
    await expect(page.getByRole("button", { name: "리포트 저장", exact: true })).toBeDisabled();
    for (const label of ["학습", "성장", "다음 방향"]) await page.getByLabel(`${label} (필수)`, { exact: true }).fill(`${label}: 스스로 문제를 나누고 프로젝트를 완성했습니다.`);
    await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "리포트를 저장했습니다" })).toBeVisible();
    await page.getByRole("button", { name: "포털에 공개", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "문자는 발송하지 않았습니다" })).toBeVisible();
    expect(mock.calls.filter(call => call.path.endsWith("/publish"))).toHaveLength(1);
    expect(mock.calls.find(call => call.path.endsWith("/publish"))?.body).toEqual({ expectedVersion: 1 });
    await expect(page.getByRole("button", { name: "리포트 보내기", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const inputs = await page.getByTestId("feedback-workspace").locator("textarea").evaluateAll(nodes => nodes.map(n => { const b = n.getBoundingClientRect(); return { x: b.x, width: b.width, right: b.right }; }));
    expect(inputs.every(b => b.x >= 0 && b.right <= width)).toBe(true);
    expect(new Set(inputs.map(b => b.width)).size).toBe(1);
    if (process.env.CAPTURE_PORTAL_REPORT === "1") { await mkdir("docs/reviews/559-portal-report", { recursive: true }); await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: `docs/reviews/559-portal-report/editor-${width}.png`, fullPage: true }); }
  });
}

test("담당 강사는 승인 작품 20개와 출결 기간을 저장하고 바로 공개한다", async ({ page }) => {
  const mock = await installPortalReportMock(page);
  const items = Array.from({ length: 22 }, (_, index) => ({ id: 900 + index, studentId: 4, studentName: "샘플학생01", courseId: 71, courseName: "Scratch", title: `작품 ${index + 1}`, description: "프로젝트", tool: "SCRATCH", sourceUrl: null, mediaType: "NONE", mediaUrl: null, mediaAltText: null, uploaderAccountId: 2, uploaderName: "Young", uploadedOnBehalf: true, reviewerAccountId: null, reviewerName: null, status: index === 21 ? "SUBMITTED" : "APPROVED", featured: false, reviewNote: null, publicComment: null, submittedAt: null, reviewedAt: null, publishedAt: null, createdAt: "2026-12-03T01:00:00Z", updatedAt: "2026-12-03T01:00:00Z", version: 1 }));
  await page.route("**/api/v1/portfolio/students/*/works?*", route => { const p = Number(new URL(route.request().url()).searchParams.get("page")); return route.fulfill({ json: { items: items.slice(p * 20, p * 20 + 20), total: 22, page: p, size: 20 } }); });
  await page.goto("/feedback"); await loginWithCredentials(page, "young");
  await page.getByRole("button", { name: "포털 리포트", exact: true }).click(); await openLegacyReport(page);
  for (const label of ["학습", "성장", "다음 방향"]) await page.getByLabel(`${label} (필수)`, { exact: true }).fill(label);
  await expect(page.getByRole("checkbox", { name: "작품 22 Scratch", exact: true })).toHaveCount(0);
  for (let i = 1; i <= 20; i++) await page.getByRole("checkbox", { name: `작품 ${i} Scratch`, exact: true }).check();
  await expect(page.getByRole("checkbox", { name: "작품 21 Scratch", exact: true })).toBeDisabled();
  await page.getByRole("checkbox", { name: "출결 요약 포함" }).check();
  const start = page.getByLabel("출결 시작일", { exact: true });
  const from = (await start.getAttribute("min"))!;
  await start.fill(from); await page.getByLabel("출결 종료일", { exact: true }).fill(from);
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await expect(page.getByRole("button", { name: "포털에 공개", exact: true })).toBeEnabled();
  expect(mock.calls.find(c => c.method === "PUT")?.body).toMatchObject({ approvedWorkIds: Array.from({ length: 20 }, (_, i) => 900 + i), attendanceReference: { from, through: from } });
  await expect(page.getByRole("button", { name: "검토 완료 (선택)" })).toHaveCount(0);
  await page.getByRole("button", { name: "포털에 공개", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "문자는 발송하지 않았습니다" })).toBeVisible();
});

test("포털 리포트 불러오기 확인·미저장 보호·409 최신본 비교·422 재선택", async ({ page }) => {
  const mock = await installPortalReportMock(page);
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "포털 리포트", exact: true }).click(); await openLegacyReport(page);
  const learning = page.getByLabel("학습 (필수)", { exact: true });
  await learning.fill("내가 작성한 학습 내용");
  await page.getByRole("button", { name: "피드백 불러오기", exact: true }).click();
  await page.getByRole("button", { name: "학기 초 불러오기" }).click();
  await expect(page.getByRole("dialog", { name: "학습 내용을 덮어쓸까요?" })).toBeVisible();
  await page.getByRole("button", { name: "취소", exact: true }).click();
  await expect(learning).toHaveValue("내가 작성한 학습 내용");
  await page.getByRole("button", { name: "학기 초 불러오기" }).click();
  await page.getByRole("button", { name: "덮어쓰기", exact: true }).click();
  await expect(learning).toHaveValue("학기 초 적응 상태를 기록한 초안입니다.");
  await page.getByRole("button", { name: "학기 피드백 · 문자", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "작성 중인 내용이 있어요" })).toBeVisible();
  await page.getByRole("button", { name: "계속 작성", exact: true }).click();
  await page.getByLabel("성장 (필수)", { exact: true }).fill("내 성장 기록");
  await page.getByLabel("다음 방향 (필수)", { exact: true }).fill("내 목표");
  mock.state.failure = 409;
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("입력 내용은 보존했습니다");
  await expect(learning).toHaveValue("학기 초 적응 상태를 기록한 초안입니다.");
  await expect(page.getByText("이번 학기에 반복문을 배웠습니다.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "내 입력으로 계속 작성" }).click();
  mock.state.failure = 422;
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("작품 선택을 해제했습니다");
  await expect(learning).toHaveValue("학기 초 적응 상태를 기록한 초안입니다.");
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await expect(page.getByRole("button", { name: "포털에 공개", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "검토 완료 (선택)" }).click();
  await expect(page.getByRole("status").filter({ hasText: "관리자 검토" })).toBeVisible();
  expect(mock.calls.filter(c => c.method === "PUT").at(-1)?.body?.version).toBe(1);
});

for (const width of [1280, 768, 390]) {
  test(`${width}px 피드백 읽기·편집·저장과 상담 배치`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    await page.unroute("**/api/v1/**");
    const mock = await installAuthMock(page, { manyFeedbackTargets: true });
    await page.goto("/feedback");
    await loginAs(page, "관리자");
    const detail = page.getByRole("article", { name: "피드백 상세" });
    await expect(detail).toContainText("학기 초 적응 상태를 기록한 초안입니다.");
    await expect(page.getByLabel("피드백 내용", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "피드백 편집" }).click();
    const input = page.getByLabel("피드백 내용", { exact: true });
    await expect(input).toBeFocused();
    await input.fill("  긴 한국어 피드백: 프로젝트를 설명하고 오류를 스스로 해결하는 연습을 이어갑니다.  ");
    await page.getByRole("button", { name: "임시저장", exact: true }).click();
    await expect(detail).toContainText("긴 한국어 피드백:");
    await expect(page.getByRole("button", { name: "피드백 편집", exact: true })).toBeVisible();
    expect(mock.getFeedbackMutations()).toHaveLength(1);
    await page.getByRole("button", { name: "학기 중", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(detail).toContainText("아직 작성한 피드백이 없습니다.");
    await page.getByRole("button", { name: "학기 초", exact: true }).click();
    await page.reload();
    await expect(detail).toContainText("긴 한국어 피드백:");
    await page.getByLabel("피드백 대상 검색").fill("담당학생12");
    await expect(detail).toContainText("Python 프로젝트와 데이터 분석 심화 과정");
    await page.getByRole("button", { name: "피드백 작성" }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const boxes = await detail.locator('textarea, button').evaluateAll(elements => elements.map(element => { const r = element.getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width }; }));
    expect(boxes.every(box => box.width > 0 && box.left >= 0 && box.right <= width)).toBe(true);
    const listBox = await page.getByRole("complementary", { name: "피드백 대상" }).boundingBox();
    const detailBox = await page.getByTestId("feedback-workspace").boundingBox();
    expect(listBox).not.toBeNull(); expect(detailBox).not.toBeNull();
    if (width === 1280) expect(Math.abs(listBox!.y - detailBox!.y)).toBeLessThanOrEqual(1);
    else expect(detailBox!.y).toBeGreaterThanOrEqual(listBox!.y + listBox!.height);
    expect(await page.locator('.button-brand:visible').count()).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath(`feedback-${width}.png`), fullPage: true });
    await page.goto("/counseling");
    if (width <= 900) await page.locator(".selected-row").first().click();
    await expect(page.getByTestId("counseling-detail")).toBeVisible();
    await expect(page.getByLabel("상담 메모 입력")).toHaveCount(0);
    await page.getByRole("button", { name: "상담 수정", exact: true }).click();
    await expect(page.getByLabel("상담 메모 입력")).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`counseling-${width}.png`), fullPage: true });
  });
}

test("피드백 미저장 보호·충돌·최신 내용 재저장", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { feedbackConflictOnce: true, includeHistoricalFeedback: true });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "피드백 편집" }).click();
  const input = page.getByLabel("피드백 내용", { exact: true });
  await input.fill("내 미저장 내용");
  await page.getByLabel("피드백 학기").selectOption("100");
  await page.getByRole("button", { name: "계속 작성" }).click();
  await expect(input).toHaveValue("내 미저장 내용");
  await page.getByRole("button", { name: "임시저장", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("서버에 더 최신 내용");
  await expect(input).toHaveValue("내 미저장 내용");
  await page.getByRole("button", { name: "최신 내용 불러오기" }).click();
  await expect(input).toHaveValue("다른 강사가 먼저 저장한 최신 내용입니다.");
  await input.fill("충돌을 확인하고 저장한 내용");
  await page.getByRole("button", { name: "임시저장", exact: true }).click();
  await expect(page.getByRole("article", { name: "피드백 상세" })).toContainText("충돌을 확인하고 저장한 내용");
  await page.getByLabel("피드백 학기").selectOption("100");
  await expect(page.getByText("지난 학기 성장 기록입니다.")).toBeVisible();
  await expect(page.getByRole("button", { name: "피드백 편집" })).toHaveCount(0);
  await page.getByRole("button", { name: "학기 중", exact: true }).click();
  await expect(page.getByText("조건에 맞는 피드백 대상이 없습니다.")).toBeVisible();
});

for (const status of ["SENT", "PENDING", "UNKNOWN", "FAILED"] as const) test(`mock 전송 ${status} 결과를 구분한다`, async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { feedbackDeliveryStatus: status });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "피드백 편집" }).click();
  await page.getByRole("button", { name: "보호자에게 전송" }).click();
  const detail = page.getByRole("article", { name: "피드백 상세" });
  if (status === "SENT") { await expect(detail).toContainText("전송한 이력"); await expect(page.getByRole("button", { name: "피드백 편집" })).toHaveCount(0); }
  if (status === "PENDING") { await expect(detail).toContainText("전송을 처리하고 있습니다"); await expect(page.getByRole("button", { name: "보호자에게 전송" })).toBeDisabled(); }
  if (status === "UNKNOWN") { await expect(detail).toContainText("전송 결과를 확인할 수 없습니다"); await expect(page.getByRole("button", { name: "보호자에게 전송" })).toBeDisabled(); }
  if (status === "FAILED") { await expect(detail).toContainText("다시 시도할 수 있습니다"); await expect(page.getByRole("button", { name: "전송 다시 시도" })).toBeEnabled(); }
  expect(mock.getFeedbackMutations()).toHaveLength(1);
});

test("상담 편집 초안을 버릴 때만 다른 대상이 열린다", async ({ page }) => {
  await page.goto("/counseling"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "상담 수정", exact: true }).click();
  await page.getByLabel("상담 메모 입력").fill("아직 저장하지 않은 상담");
  await page.getByRole("button", { name: /상담학생/ }).nth(1).click();
  await page.getByRole("button", { name: "계속 작성" }).click();
  await expect(page.getByLabel("상담 메모 입력")).toHaveValue("아직 저장하지 않은 상담");
  await page.getByRole("button", { name: /상담학생/ }).nth(1).click();
  await page.getByRole("button", { name: "이동하기", exact: true }).click();
  await expect(page.getByLabel("상담 메모 입력")).toHaveCount(0);
});

for (const login of ["staff", "sample-student"]) test(`${login} 직접 URL은 피드백 권한을 우회하지 않는다`, async ({ page }) => {
  const requests: string[] = [];
  page.on("request", request => { if (request.url().includes("/feedback")) requests.push(request.url()); });
  await page.goto("/feedback"); await loginWithCredentials(page, login);
  await expect(page).not.toHaveURL(/\/feedback$/);
  await expect(page.getByRole("link", { name: "학기 피드백", exact: true })).toHaveCount(0);
  expect(requests.filter(url => url.includes("/api/v1/"))).toHaveLength(0);
});

test("강사 피드백 권한의 메뉴와 직접 URL을 일치시킨다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: [] });
  await page.goto("/feedback"); await loginWithCredentials(page, "young");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("link", { name: "학기 피드백", exact: true })).toHaveCount(0);
});

test("담당 강사는 피드백 메뉴에서 조회하고 빈 검색을 복구한다", async ({ page }) => {
  await page.goto("/feedback"); await loginWithCredentials(page, "young");
  await expect(page.getByRole("article", { name: "피드백 상세" })).toContainText("Young");
  await expect(page.getByRole("link", { name: "학기 피드백", exact: true })).toBeVisible();
  await page.getByLabel("피드백 대상 검색").fill("없는 학생");
  await expect(page.getByText("조건에 맞는 피드백 대상이 없습니다.")).toBeVisible();
  await page.getByLabel("피드백 대상 검색").fill("");
  await expect(page.getByRole("button", { name: "피드백 편집" })).toBeVisible();
});

test("피드백 조회 오류 재시도와 저장 권한 오류는 성공으로 표시하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { feedbackDraftFailureOnce: 403 });
  await page.route("**/api/v1/feedback/semesters?*", route => route.fulfill({ status: 500, json: {} }));
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await expect(page.getByRole("alert")).toContainText("피드백을 불러오지 못했습니다.");
  await page.unroute("**/api/v1/feedback/semesters?*");
  await page.getByRole("button", { name: "다시 불러오기" }).click();
  await page.getByRole("button", { name: "피드백 편집" }).click();
  await page.getByLabel("피드백 내용", { exact: true }).fill("권한 오류에도 보존할 초안");
  await page.getByRole("button", { name: "임시저장", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("저장할 권한이 없습니다");
  await expect(page.getByLabel("피드백 내용", { exact: true })).toHaveValue("권한 오류에도 보존할 초안");
});

test("상담 다음 연락의 현지 시각을 instant로 저장한다", async ({ page }) => {
  await page.goto("/counseling"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "상담 수정", exact: true }).click();
  await page.getByLabel("다음 연락 일시").fill("2026-12-04T14:30");
  const request = page.waitForRequest(request => request.url().endsWith("/consultation-leads/31/status") && request.method() === "PATCH");
  await page.getByRole("button", { name: "다음 연락 저장" }).click();
  const mutation = (await request).postDataJSON();
  // The browser's local datetime is serialized without changing the intended instant.
  const expected = await page.evaluate(() => new Date("2026-12-04T14:30").toISOString());
  expect(mutation.nextContactAt).toBe(expected);
  await expect(page.getByLabel("다음 연락 일시")).toHaveValue("2026-12-04T14:30");
  await expect(page.getByRole("button", { name: "다음 연락 저장" })).toBeDisabled();
});

for (const clear of [true, false]) test(clear ? "늦은 상담 상세 응답이 해제한 선택을 되살리지 않는다" : "늦은 상담 상세 응답이 새로 고른 대상을 덮지 않는다", async ({ page }) => {
  await page.goto("/counseling");
  const loaded = page.waitForResponse(response => response.url().endsWith("/consultation-leads/31"));
  await loginAs(page, "관리자");
  const detail = await (await loaded).json();
  let release!: () => void;
  const delayed = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/consultation-leads/32", async route => { await delayed; await route.fulfill({ json: { ...detail, lead: { ...detail.lead, leadId: 32, studentName: "늦게 도착한 상담" } } }); });
  await page.getByRole("button", { name: /상담학생/ }).nth(1).click();
  if (clear) {
    await page.getByLabel("상담 검색").fill("없는 학생");
    await page.getByRole("button", { name: "필터 초기화" }).click();
  } else {
    await page.getByRole("button", { name: /상담학생/ }).first().click();
    await expect(page.getByTestId("counseling-detail").getByRole("heading", { name: "상담학생", exact: true })).toBeVisible();
  }
  const completed = page.waitForResponse(response => response.url().endsWith("/consultation-leads/32"));
  release(); await (await completed).finished();
  if (clear) await expect(page.getByTestId("counseling-detail")).toHaveCount(0);
  else await expect(page.getByTestId("counseling-detail")).not.toContainText("늦게 도착한 상담");
});

test("피드백 200% 글자 크기와 reduced motion에서도 편집 가능", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await page.getByRole("button", { name: "피드백 편집" }).click();
  await expect(page.getByLabel("피드백 내용", { exact: true })).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByRole("button", { name: "임시저장", exact: true })).toBeVisible();
});
