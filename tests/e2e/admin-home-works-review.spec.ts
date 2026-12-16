import { expect, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

const stamp = "2026-08-24T01:00:00Z";
const work = { id: 901, studentId: 4, studentName: "샘플학생01", courseId: 71, courseName: "Python C1", title: "나만의 우주 탐험 게임", description: "방향키로 우주선을 움직여 별을 모아요.", tool: "PYGAME", sourceUrl: "https://github.com/example/space", mediaType: "NONE", mediaUrl: null, mediaAltText: null, mediaUploadId: null, uploaderAccountId: 3, uploaderName: "샘플학생01", uploadedOnBehalf: false, reviewerAccountId: null, reviewerName: null, status: "SUBMITTED", featured: false, reviewNote: null, publicComment: null, submittedAt: stamp, reviewedAt: null, publishedAt: null, version: 2, createdAt: stamp, updatedAt: stamp };
const second = { ...work, id: 902, studentId: 5, studentName: "이서윤", courseName: "Scratch B2", title: "아주 긴 제목을 가진 작품으로 모바일에서 줄바꿈과 넘침을 확인하는 미로 탈출 게임", tool: "SCRATCH", sourceUrl: null, submittedAt: "2026-08-24T06:30:00Z" };
const queue = (items: unknown[]) => ({ items, total: items.length, page: 0, size: 20 });
const panelOf = (page: import("@playwright/test").Page) => page.locator("section").filter({ has: page.getByRole("heading", { name: "작품 확인", exact: true }) }).last();

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-25T11:00:00+09:00"));
});

test("관리자는 운영 홈에서 캠퍼스 전체 대기 작품을 보고 수정 요청하면 목록에서 빠진다", async ({ page }) => {
  let reviewed = false;
  const queueRequests: string[] = [];
  await page.route("**/api/v1/portfolio/review-queue*", route => { queueRequests.push(new URL(route.request().url()).search); return route.fulfill({ json: queue(reviewed ? [second] : [work, second]) }); });
  await page.route("**/api/v1/portfolio/students/4/works/901/review", async route => {
    expect(route.request().postDataJSON()).toEqual({ version: 2, decision: "REQUEST_CHANGES", reviewNote: "실행 방법을 설명에 적어 주세요.", publicComment: null });
    reviewed = true;
    await route.fulfill({ json: { ...work, status: "CHANGES_REQUESTED", reviewNote: "실행 방법을 설명에 적어 주세요.", version: 3 } });
  });
  await page.goto("/dashboard"); await loginAs(page, "관리자");
  const panel = panelOf(page);
  await expect(panel.getByText("2개 대기", { exact: true })).toBeVisible();
  // 서버 대기열은 page·size만 받는다. 강사·반 필터 쿼리를 보내지 않는다.
  expect(queueRequests[0]).toBe("?page=0&size=20");
  const row = panel.getByRole("listitem").filter({ hasText: "나만의 우주 탐험 게임" });
  await expect(row.getByText("샘플학생01", { exact: true })).toBeVisible();
  await expect(row.locator('[data-status="확인 대기"]')).toBeVisible();
  await expect(row.getByRole("definition").filter({ hasText: "Python C1" })).toBeVisible();
  await expect(row.locator(`time[datetime="${stamp}"]`)).toHaveText("8월 24일 오전 10:00");

  await row.getByRole("button", { name: "고쳐 달라고 하기" }).click();
  const dialog = page.getByRole("dialog", { name: "샘플학생01 · 수정 요청" });
  await expect(dialog.getByLabel("학생에게 요청할 수정 내용")).toBeFocused();
  await dialog.getByRole("button", { name: "수정 요청", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("수정할 내용을 적어 주세요.");
  await dialog.getByLabel("학생에게 요청할 수정 내용").fill("실행 방법을 설명에 적어 주세요.");
  await dialog.getByRole("button", { name: "수정 요청", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(panel.getByText("나만의 우주 탐험 게임")).toHaveCount(0);
  await expect(panel.getByText("1개 대기", { exact: true })).toBeVisible();
  expect(reviewed).toBe(true);
});

test("마지막 페이지의 작품을 처리하면 남은 대기 작품이 있는 페이지로 돌아간다", async ({ page }) => {
  const earlierWorks = Array.from({ length: 20 }, (_, index) => ({ ...second, id: 910 + index, title: `앞선 대기 작품 ${index + 1}` }));
  let reviewed = false;
  await page.route("**/api/v1/portfolio/review-queue*", route => {
    const requestedPage = Number(new URL(route.request().url()).searchParams.get("page"));
    const items = requestedPage === 0 ? earlierWorks : reviewed ? [] : [work];
    return route.fulfill({ json: { items, total: reviewed ? 20 : 21, page: requestedPage, size: 20 } });
  });
  await page.route("**/api/v1/portfolio/students/4/works/901/review", route => {
    reviewed = true;
    return route.fulfill({ json: { ...work, status: "APPROVED", version: 3 } });
  });
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const panel = panelOf(page);
  await panel.getByRole("button", { name: "다음" }).click();
  await expect(panel.getByText(work.title, { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "작품 확인", exact: true }).click();
  await page.getByRole("button", { name: "확인하고 공개" }).click();
  await expect(panel.getByText("20개 대기", { exact: true })).toBeVisible();
  await expect(panel.getByText("앞선 대기 작품 1", { exact: true })).toBeVisible();
  await expect(panel.getByText("확인할 작품이 없어요.")).toHaveCount(0);
});

test("대기 작품이 없으면 건수를 숨기고 다음 행동을 안내한다", async ({ page }) => {
  await page.route("**/api/v1/portfolio/review-queue*", route => route.fulfill({ json: queue([]) }));
  await page.goto("/dashboard"); await loginAs(page, "관리자");
  const panel = panelOf(page);
  await expect(panel.getByText("확인할 작품이 없어요.")).toBeVisible();
  await expect(panel.getByText(/개 대기$/)).toHaveCount(0);
  await panel.getByRole("link", { name: "학생 관리에서 학생별 작품 보기" }).click();
  await expect(page).toHaveURL(/\/students/);
});

test("운영 직원 홈에는 작품 확인 영역과 요청이 없다", async ({ page }) => {
  let portfolioRequests = 0;
  page.on("request", request => { if (new URL(request.url()).pathname.startsWith("/api/v1/portfolio/")) portfolioRequests++; });
  await page.goto("/dashboard"); await loginWithCredentials(page, "staff");
  await expect(page.getByRole("region", { name: "연락할 학생" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "작품 확인", exact: true })).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  expect(portfolioRequests).toBe(0);
});

for (const width of [1280, 390]) {
  test.describe(`${width}px`, () => {
    test.use({ hasTouch: width < 1280 });
    test(`관리자 작품 확인 영역은 ${width}px에서 이웃 패널과 정렬되고 넘치지 않는다`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
      await page.route("**/api/v1/portfolio/review-queue*", route => route.fulfill({ json: queue([work, second]) }));
      await page.goto("/dashboard"); await loginAs(page, "관리자");
      const panel = panelOf(page);
      await expect(panel.getByText(second.title)).toBeVisible();
      await panel.scrollIntoViewIfNeeded();
      const box = (await panel.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width);
      // 운영 홈 왼쪽 열은 다음 수업 → 연락할 학생 → 오늘 공유된 내용이 먼저이고, 작품 확인은 그 아래에 같은 폭으로 붙는다.
      const previous = await panel.evaluate(element => {
        const node = element.previousElementSibling;
        const rect = node?.getBoundingClientRect();
        return rect ? { bottom: rect.bottom, x: rect.x, width: rect.width, isOperations: Boolean(node?.querySelector("h2, h3")?.textContent?.includes("오늘 공유된 내용")) } : null;
      });
      const top = await panel.evaluate(element => element.getBoundingClientRect().top);
      expect(previous).not.toBeNull();
      expect(previous!.isOperations).toBe(true);
      expect(previous!.bottom).toBeLessThanOrEqual(top);
      expect(Math.abs(previous!.x - box.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(previous!.width - box.width)).toBeLessThanOrEqual(1);
      for (const item of await panel.getByRole("listitem").all()) {
        const name = (await item.locator("strong").first().boundingBox())!;
        const badge = (await item.locator("[data-status]").boundingBox())!;
        // 학생 이름과 상태 pill은 같은 줄에서 세로 중앙이 맞는다.
        expect(Math.abs((name.y + name.height / 2) - (badge.y + badge.height / 2))).toBeLessThanOrEqual(2);
        expect(badge.x + badge.width).toBeLessThanOrEqual(box.x + box.width);
        const itemBox = (await item.boundingBox())!;
        expect(itemBox.x + itemBox.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
        const buttons = await item.getByRole("button").all();
        const tops = [] as number[];
        for (const button of buttons) {
          const rect = (await button.boundingBox())!;
          expect(rect.height).toBeGreaterThanOrEqual(width < 1280 ? 44 : 40);
          expect(rect.x + rect.width).toBeLessThanOrEqual(box.x + box.width);
          tops.push(rect.y);
        }
        // 확인과 고쳐 달라고 하기 버튼은 같은 행에서 상단이 맞는다.
        expect(Math.abs(tops[0] - tops[1])).toBeLessThanOrEqual(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  });
}
