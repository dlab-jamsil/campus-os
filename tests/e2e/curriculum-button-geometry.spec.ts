import type { Locator } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installCurriculumBoardMock } from "./support/curriculum-board-fixture";
import { reviewCapture } from "./support/review-capture";

for (const width of [1280, 768, 390, 320]) {
  test.describe(`${width}px 커리큘럼 버튼`, () => {
    test.use({ viewport: { width, height: width === 1280 ? 720 : 844 }, hasTouch: width !== 1280 });
    test("저장·게시·미리보기·공개 링크가 공용 크기와 행 정렬을 유지한다", async ({ page }) => {
      await installCurriculumBoardMock(page);
      await page.goto("/curriculum?node=pas1&edit=1");
      await loginAs(page, "관리자");
      const minimum = width === 1280 ? 40 : 44;
      const box = async (control: Locator) => {
        await expect(control).toBeVisible();
        const bounds = (await control.boundingBox())!;
        expect(bounds.height).toBeGreaterThanOrEqual(minimum);
        return bounds;
      };
      const aligned = async (first: Locator, second: Locator) => {
        const a = await box(first), b = await box(second);
        expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(a.height - b.height)).toBeLessThanOrEqual(1);
      };
      const save = page.getByRole("button", { name: "초안 저장", exact: true });
      const publish = page.getByRole("button", { name: "게시", exact: true });
      await aligned(save, publish);
      await box(page.getByRole("button", { name: "상세 미리보기" }));
      const publicLink = page.getByRole("link", { name: "공개 페이지 열기" });
      await aligned(publicLink, page.getByRole("button", { name: "주소 복사" }));
      await expect(publicLink).toHaveCSS("text-decoration-line", "none");
      await expect(publicLink).toHaveCSS("color", await save.evaluate(el => getComputedStyle(el).color));
      await page.getByLabel("과정 이름", { exact: true }).fill("Python AI Studio 1 개정");
      await expect(save).toBeEnabled();
      await aligned(save, publish);
      await save.click();
      await expect(publish).toBeEnabled();
      await aligned(save, publish);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: reviewCapture(`492-curriculum/button-fix/editor-${width}.png`), fullPage: true, animations: "disabled" });
      await page.getByRole("button", { name: "상세 미리보기" }).click();
      await expect(page.getByRole("dialog", { name: "Python AI Studio 1 개정", exact: true })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("button", { name: "상세 미리보기" })).toBeFocused();
    });
  });
}
