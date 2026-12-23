import { expect, loginAs, test } from "./support/core-flow-fixture";

const actions = {
  students: "학생 등록", instructors: "강사 추가", accounts: "계정 추가",
  schedule: "수업 추가", dashboard: "공지 등록", counseling: "새 상담 등록",
  contests: "학생 신청·수상 등록", operations: "공유 내용 저장", attendance: "",
};

for (const width of [390, 768, 1280]) {
  for (const [path, name] of Object.entries(actions)) {
    test(`${path} 작업 표시와 크기 ${width}px`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
      if (path === "accounts") await page.route("**/api/v1/accounts/students?*", route => route.fulfill({ json: {
        items: [], page: 0, size: 20, totalElements: 0, totalPages: 0,
      } }));
      await page.goto("/" + path);
      await loginAs(page, "관리자");
      const button = (label: string | RegExp) => page.getByRole("button", { name: label, exact: true });
      if (path === "schedule") await button("토요일").click();
      await page.waitForLoadState("networkidle");
      const height = width <= 900 ? 44 : 40;
      if (name) {
        const primary = button(name);
        await expect(primary).toHaveText(path === "operations" ? "저장" : name);
        await expect(primary.locator("svg")).toHaveCount(path === "operations" ? 0 : 1);
        await expect(primary).toHaveClass(/primary-button/);
        expect((await primary.boundingBox())!.height).toBeGreaterThanOrEqual(height);
        await primary.scrollIntoViewIfNeeded();
      }
      if (path === "accounts") await expect(button("미발급 일괄 발급")).toBeVisible();
      const icon = path === "contests" ? button(/NYPC.*학생 신청·수상 등록$/)
        : path === "schedule" ? button(/토요 파이썬 토요일 10:00 학생 명단 편집$/)
        : path === "attendance" && width === 390 ? button(/자세히 보기$/).first() : null;
      if (icon) {
        await expect(icon).toBeVisible();
        await icon.scrollIntoViewIfNeeded();
        const bounds = (await icon.boundingBox())!;
        expect(Math.min(bounds.width, bounds.height)).toBeGreaterThanOrEqual(height);
        if (path === "contests") {
          const card = (await icon.locator("..").boundingBox())!;
          expect(bounds.x + bounds.width).toBeLessThanOrEqual(card.x + card.width);
          expect(bounds.y + bounds.height).toBeLessThanOrEqual(card.y + card.height);
        }
        await icon.hover();
        await expect(page.locator(".icon-tooltip")).toHaveText((await icon.getAttribute("aria-label"))!);
        await page.keyboard.press("Escape");
        await expect(page.locator(".icon-tooltip")).toHaveCount(0);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath(`${path}-${width}.png`), fullPage: true });
    });
  }
}
