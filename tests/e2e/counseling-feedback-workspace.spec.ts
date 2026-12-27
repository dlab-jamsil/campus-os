import { installPortalReportMock, openLegacyReport } from "./support/portal-report-fixture";
import { mkdir } from "node:fs/promises";
import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

for (const width of [1280, 768, 390]) {
  test(`${width}px 포털 리포트는 세 구획 저장 후 문자 없이 공개한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    const mock = await installPortalReportMock(page);
    await page.goto("/feedback"); await loginAs(page, "관리자");
    await page.getByRole("tab", { name: "포털 리포트", exact: true }).click(); await openLegacyReport(page);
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
  await page.getByRole("tab", { name: "포털 리포트", exact: true }).click(); await openLegacyReport(page);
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
  await expect(page.getByRole("button", { name: /^(승인|반려)$/ })).toHaveCount(0);
  await page.getByRole("button", { name: "포털에 공개", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "문자는 발송하지 않았습니다" })).toBeVisible();
});

test("포털 리포트 불러오기 확인·미저장 보호·409 최신본 비교·422 재선택", async ({ page }) => {
  const mock = await installPortalReportMock(page);
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "포털 리포트", exact: true }).click(); await openLegacyReport(page);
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
  await page.getByRole("tab", { name: "지난 피드백", exact: true }).click();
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
  await page.getByRole("button", { name: "승인", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "리포트를 승인했어요" })).toBeVisible();
  expect(mock.calls.filter(c => c.method === "PUT").at(-1)?.body?.version).toBe(1);
});

for (const width of [1280, 768, 390]) {
  test(`${width}px 지난 피드백 읽기와 상담 배치`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    await page.unroute("**/api/v1/**");
    const mock = await installAuthMock(page, { manyFeedbackTargets: true });
    await page.goto("/feedback?view=feedback");
    await loginAs(page, "관리자");
    const detail = page.getByRole("article", { name: "피드백 상세" });
    await expect(detail).toContainText("학기 초 적응 상태를 기록한 초안입니다.");
    await expect(page.getByLabel("피드백 내용", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "학기 중", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(detail).toContainText("이 단계에 남긴 피드백이 없어요.");
    await page.getByRole("button", { name: "학기 초", exact: true }).click();
    await page.getByLabel("피드백 대상 검색").fill("담당학생12");
    await expect(detail).toContainText("Python 프로젝트와 데이터 분석 심화 과정");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const boxes = await detail.locator("a, p, strong").evaluateAll(elements => elements.map(element => { const r = element.getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width }; }));
    expect(boxes.every(box => box.width > 0 && box.left >= 0 && box.right <= width)).toBe(true);
    const listBox = await page.getByRole("complementary", { name: "피드백 대상" }).boundingBox();
    const detailBox = await page.getByTestId("feedback-workspace").boundingBox();
    expect(listBox).not.toBeNull(); expect(detailBox).not.toBeNull();
    if (width === 1280) expect(Math.abs(listBox!.y - detailBox!.y)).toBeLessThanOrEqual(1);
    else expect(detailBox!.y).toBeGreaterThanOrEqual(listBox!.y + listBox!.height);
    expect(mock.getFeedbackMutations()).toHaveLength(0);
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

test("지난 학기 이력은 종료된 수강의 보낸 피드백만 보여 준다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { includeHistoricalFeedback: true });
  await page.goto("/feedback?view=feedback"); await loginAs(page, "관리자");
  await page.getByLabel("피드백 학기").selectOption("100");
  await expect(page.getByText("지난 학기 성장 기록입니다.")).toBeVisible();
  await expect(page.getByRole("article", { name: "피드백 상세" })).toContainText("보호자에게 보냈어요.");
  await expect(page.getByRole("region", { name: "제외와 검토" })).toHaveCount(0);
  await page.getByRole("button", { name: "학기 중", exact: true }).click();
  await expect(page.getByText("조건에 맞는 피드백 대상이 없습니다.")).toBeVisible();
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
  await page.goto("/feedback?view=feedback"); await loginWithCredentials(page, "young");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("link", { name: "학기 피드백", exact: true })).toHaveCount(0);
});

test("담당 강사는 피드백 메뉴에서 조회하고 빈 검색을 복구한다", async ({ page }) => {
  await page.goto("/feedback?view=feedback"); await loginWithCredentials(page, "young");
  await expect(page.getByRole("article", { name: "피드백 상세" })).toContainText("Young");
  await expect(page.getByRole("link", { name: "학기 피드백", exact: true })).toBeVisible();
  await page.getByLabel("피드백 대상 검색").fill("없는 학생");
  await expect(page.getByText("조건에 맞는 피드백 대상이 없습니다.")).toBeVisible();
  await page.getByLabel("피드백 대상 검색").fill("");
  await expect(page.getByRole("article", { name: "피드백 상세" })).toContainText("학기 초 적응 상태를 기록한 초안입니다.");
});

test("피드백 조회 오류는 다시 불러오기 전까지 이력을 보여 주지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page);
  await page.route("**/api/v1/feedback/semesters?*", route => route.fulfill({ status: 500, json: {} }));
  await page.goto("/feedback?view=feedback"); await loginAs(page, "관리자");
  await expect(page.getByRole("alert")).toContainText("피드백을 불러오지 못했습니다.");
  await expect(page.getByRole("article", { name: "피드백 상세" })).toHaveCount(0);
  await page.unroute("**/api/v1/feedback/semesters?*");
  await page.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(page.getByRole("article", { name: "피드백 상세" })).toContainText("학기 초 적응 상태를 기록한 초안입니다.");
});

test.describe("해외 브라우저", () => {
  test.use({ timezoneId: "America/New_York" });
  test("체험 수업의 한국 시각을 instant로 저장한다", async ({ page }) => {
    await page.goto("/counseling"); await loginAs(page, "관리자");
    await page.getByRole("button", { name: "새 상담 등록" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("학생 이름").fill("체험학생");
    await dialog.getByLabel("보호자 연락처").fill("010-0000-9999");
    await dialog.getByLabel("체험 수업 일시").fill("2026-12-04T14:30");
    const request = page.waitForRequest(request => request.url().endsWith("/consultation-leads") && request.method() === "POST");
    await dialog.getByRole("button", { name: "상담 등록", exact: true }).click();
    expect((await request).postDataJSON().trialClassAt).toBe("2026-12-04T05:30:00.000Z");
    await expect(page.getByTestId("counseling-detail")).toContainText("오후 2:30");
  });
});

test("상담 결과 충돌 후 초안으로 재시도하고 최초 문의를 유지한 채 다시 수정한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { includeSecondCurriculumCourse: true });
  await page.goto("/counseling");
  const loaded = page.waitForResponse(response => response.url().endsWith("/consultation-leads/31"));
  await loginAs(page, "관리자");
  const detail = await (await loaded).json();
  let attempts = 0;
  await page.route("**/api/v1/consultation-leads/31", async route => {
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON();
      expect(body).toMatchObject({ version: detail.lead.version, interestedCourseId: 71, guardianPhone: null, source: detail.lead.source });
      detail.lead.version++;
      if (++attempts === 1) {
        detail.lead.source = "기존 직접 입력";
        return route.fulfill({ status: 409, json: { code: "LEAD_VERSION_CONFLICT" } });
      }
      Object.assign(detail.lead, { recommendedCourseId: body.recommendedCourseId, recommendedCourseName: "Python C2", fit: body.fit, recommendationNote: body.recommendationNote });
    }
    return route.fulfill({ json: detail });
  });
  const panel = page.getByTestId("counseling-detail");
  await panel.getByRole("button", { name: "상담 수정" }).press("Enter");
  const course = panel.getByLabel("추천 수업");
  await course.selectOption("72");
  await panel.getByLabel("수업 적합도").selectOption("MEDIUM");
  const reason = panel.getByLabel("추천 사유");
  await reason.fill("반복문까지 익혔습니다.");
  const save = panel.getByRole("button", { name: "상담 결과 저장" });
  await save.press("Enter");
  await expect(panel.getByRole("alert")).toBeVisible();
  await expect(panel).toContainText("기존 직접 입력");
  await expect(reason).toHaveValue("반복문까지 익혔습니다.");
  await expect(course).toHaveValue("72");
  await save.press("Enter");
  await expect(panel).toContainText("Python C2");
  await expect(panel).toContainText("Python C1");
  await expect(panel).toContainText("수업 적합도 보통");
  await panel.getByRole("button", { name: "편집 닫기" }).click();
  await panel.getByRole("button", { name: "상담 수정" }).click();
  await reason.fill("심화 과정 권장");
  await save.click();
  await expect(save).toBeDisabled();
  await panel.getByRole("button", { name: "편집 닫기" }).click();
  await expect(panel).toContainText("심화 과정 권장");
  expect(attempts).toBe(3);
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

test("피드백 200% 글자 크기와 reduced motion에서도 이력을 읽을 수 있다", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/feedback?view=feedback"); await loginAs(page, "관리자");
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await expect(page.getByRole("article", { name: "피드백 상세" })).toContainText("학기 초 적응 상태를 기록한 초안입니다.");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByRole("tab", { name: "리포트 안내", exact: true })).toBeVisible();
});
