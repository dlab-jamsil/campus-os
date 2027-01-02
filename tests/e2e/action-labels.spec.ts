import { expect, loginAs, test } from "./support/core-flow-fixture";

const actions = {
  lessons: "교안 만들기", testing: "테스트 만들기", messages: "템플릿 추가",
  "curriculum?view=catalog": "과정 추가",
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
      if (path === "messages") await page.getByRole("tab", { name: "템플릿", exact: true }).click();
      if (path === "operations" && width <= 1000) await button("기록 쓰기").click();
      if (path === "schedule") await button("토요일").click();
      await page.waitForLoadState("networkidle");
      const height = width <= 900 ? 44 : 40;
      if (name) {
        const primary = button(name);
        await expect(primary).toHaveText(path === "operations" ? "저장" : name);
        await expect(primary.locator("svg")).toHaveCount(path === "operations" ? 0 : 1);
        await expect(primary).toHaveClass(/primary-button/);
        await expect(primary).not.toHaveClass(/button-brand/);
        expect((await primary.boundingBox())!.height).toBeGreaterThanOrEqual(height);
        await primary.scrollIntoViewIfNeeded();
      }
      if (path === "accounts") await expect(button("미발급 일괄 발급")).toBeVisible();
      const icon = path === "contests" ? button(/NYPC.*학생 신청·수상 등록$/)
        : path === "schedule" ? button(/토요 파이썬 토요일 10:00 학생 명단 편집$/)
        : path === "attendance" && width === 390 ? button(/출결 상세$/).first() : null;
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
      const capture = (screen: string) => page.screenshot({ path: info.outputPath(`${screen}-${width}.png`), fullPage: true });
      await capture(path.split("?")[0]);
      if (path === "dashboard") {
        const draft = page.getByLabel("공유할 내용", { exact: true });
        await draft.fill("공유할 내용입니다.");
        await expect(button("공지 등록")).toHaveClass(/ghost-button/);
        await expect(button("공유 내용 저장")).toHaveClass(/primary-button/);
        await capture("draft");
        await draft.clear();
        await expect(button("공지 등록")).toHaveClass(/primary-button/);
      }
      if (path.startsWith("curriculum")) {
        await page.getByRole("tab", { name: "로드맵 편집" }).click();
        await expect(button(name)).toHaveText(name);
        await expect(button(name)).toHaveClass(/primary-button/);
        await expect(button(name).locator("svg")).toHaveCount(1);
        await capture("roadmap");
      }
      if (path === "attendance" && icon) {
        await icon.click();
        await expect(icon).toHaveAttribute("aria-expanded", "true");
        await icon.click();
        await expect(icon).toHaveAttribute("aria-expanded", "false");
      }
      if (path === "contests") {
        const more = button("NYPC 대회 더보기");
        const menu = page.getByRole("group", { name: "NYPC 대회 작업" });
        await more.evaluate(el => el.scrollIntoView({ block: "center" }));
        await more.press("Enter");
        await expect(menu).toBeVisible();
        await expect(more).toHaveAttribute("aria-expanded", "true");
        const trigger = (await more.boundingBox())!;
        const popup = (await menu.boundingBox())!;
        expect(popup.y - trigger.y - trigger.height).toBeCloseTo(6, 0);
        expect(popup.x + popup.width).toBeCloseTo(trigger.x + trigger.width, 0);
        expect(popup.x).toBeGreaterThanOrEqual(0);
        expect(popup.x + popup.width).toBeLessThanOrEqual(width);
        expect(popup.y + popup.height).toBeLessThanOrEqual(page.viewportSize()!.height);
        await page.screenshot({ path: info.outputPath(`more-${width}.png`) });
        await button("삭제").press("Enter");
        await expect(page.getByRole("dialog").getByRole("button", { name: "취소" })).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(more).toBeFocused();
        await more.click();
        await button("삭제").click();
        await page.getByRole("dialog").getByRole("button", { name: "취소" }).click();
        await expect(more).toBeFocused();
        await more.click();
        await button("보관").click();
        await expect(page.getByRole("group", { name: "NYPC", exact: true })).toContainText("보관됨");
        await expect(menu).toBeHidden();
        await expect(more).toHaveAttribute("aria-expanded", "false");
        await expect(more).toBeFocused();
      }
    });
  }
}
