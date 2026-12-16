import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { installTeacherHomeMock } from "./support/teacher-home-mock";

const stamp = "2026-12-03T01:00:00Z";
const work = { id: 901, studentId: 4, studentName: "샘플학생01", courseId: 71, courseName: "Python C1", title: "나만의 우주 탐험 게임", description: "방향키로 우주선을 움직여 별을 모아요.", tool: "PYGAME", sourceUrl: "https://github.com/example/space", mediaType: "NONE", mediaUrl: null, mediaAltText: null, mediaUploadId: null, uploaderAccountId: 3, uploaderName: "샘플학생01", uploadedOnBehalf: false, reviewerAccountId: null, reviewerName: null, status: "SUBMITTED", featured: false, reviewNote: null, publicComment: null, submittedAt: stamp, reviewedAt: null, publishedAt: null, version: 2, createdAt: stamp, updatedAt: stamp };
const queue = (items = [work]) => ({ items, total: items.length, page: 0, size: 20 });

test("강사 홈에서 기존 검토 명령으로 공개하면 대기 목록이 갱신된다", async ({ page }) => {
  await installTeacherHomeMock(page, { noMissing: true });
  let reviewed = false;
  await page.route("**/api/v1/portfolio/review-queue*", route => route.fulfill({ json: queue(reviewed ? [] : [work]) }));
  await page.route("**/api/v1/portfolio/students/4/works/901/review", async route => {
    expect(route.request().postDataJSON()).toEqual({ version: 2, decision: "APPROVE", reviewNote: "", publicComment: "멋진 움직임이에요." });
    reviewed = true;
    await route.fulfill({ json: { ...work, status: "APPROVED", publicComment: "멋진 움직임이에요.", version: 3 } });
  });
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await expect(page.getByRole("heading", { name: "작품 확인", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "작품 확인", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("보호자에게 공개할 한마디")).toBeFocused();
  await expect(page.getByRole("button", { name: "수정 요청", exact: true })).toHaveCount(0);
  await page.getByLabel("보호자에게 공개할 한마디").fill("멋진 움직임이에요.");
  await page.getByRole("button", { name: "확인하고 공개" }).click();
  await expect(page.getByText("확인할 작품이 없어요.")).toBeVisible();
  expect(reviewed).toBe(true);
});

test("학생 기록 권한이 없으면 작품 검토 영역과 요청을 숨긴다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { capabilities: [] });
  let portfolioRequests = 0;
  page.on("request", request => { if (new URL(request.url()).pathname.startsWith("/api/v1/portfolio/")) portfolioRequests++; });
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await expect(page.getByRole("heading", { name: "강사 홈", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "작품 확인", exact: true })).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  expect(portfolioRequests).toBe(0);
});

test("검토 목록은 로딩과 오류를 구분하고 재시도 후 빈 상태를 보여준다", async ({ page }) => {
  await installTeacherHomeMock(page, { noMissing: true });
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let calls = 0;
  await page.route("**/api/v1/portfolio/review-queue*", async route => {
    calls++;
    if (calls === 1) { await pending; await route.fulfill({ status: 500, json: { message: "작품 목록을 불러오지 못했어요." } }); }
    else await route.fulfill({ json: queue([]) });
  });
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await expect(page.getByText("작품을 불러오는 중이에요.")).toBeVisible();
  release();
  const panel = page.locator("section").filter({ has: page.getByRole("heading", { name: "작품 확인", exact: true }) }).last();
  await expect(panel.getByRole("alert")).toBeVisible();
  await panel.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(panel.getByText("확인할 작품이 없어요.")).toBeVisible();
  expect(calls).toBe(2);
});

for (const width of [1280, 768, 390]) {
  test.describe(`${width}px`, () => {
    test.use({ hasTouch: width < 1280 });
    test(`작품 검토 영역은 ${width}px에서 이웃 패널과 겹치지 않는다`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
      await installTeacherHomeMock(page, { noMissing: true });
      await page.route("**/api/v1/portfolio/review-queue*", route => route.fulfill({ json: queue() }));
      await page.goto("/dashboard"); await loginAs(page, "Young 강사");
      const panel = page.locator("section").filter({ has: page.getByRole("heading", { name: "작품 확인", exact: true }) }).last();
      await expect(panel.getByText(work.title, { exact: false })).toBeVisible();
      await panel.getByRole("heading", { name: "작품 확인", exact: true }).click();
      await panel.scrollIntoViewIfNeeded();
      const box = await panel.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      const neighbors = await panel.evaluate(element => {
        const slot = element.parentElement!;
        return Array.from(slot.parentElement!.children)
          .filter(other => other !== slot)
          .map(other => other.getBoundingClientRect())
          .filter(rect => rect.height > 0)
          .map(rect => ({ bottom: rect.bottom, x: rect.x, width: rect.width }));
      });
      expect(neighbors.length).toBeGreaterThan(0);
      for (const neighbor of neighbors) {
        expect(neighbor.bottom).toBeLessThanOrEqual(box!.y);
        expect(Math.abs(neighbor.x - box!.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(neighbor.width - box!.width)).toBeLessThanOrEqual(1);
      }
      for (const button of await panel.getByRole("button").all()) {
        const rect = await button.boundingBox();
        expect(rect!.height).toBeGreaterThanOrEqual(width < 1280 ? 44 : 40);
        expect(rect!.x + rect!.width).toBeLessThanOrEqual(box!.x + box!.width);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `/tmp/teacher-home-works-${width}.png`, fullPage: true, animations: "disabled" });
    });
  });
}
