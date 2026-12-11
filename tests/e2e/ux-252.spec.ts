import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("알림은 Tab·Shift+Tab을 패널 안에 유지하고 Escape로 닫아 초점을 돌려준다", async ({ page }) => {
  await page.goto("/"); await loginAs(page, "관리자");
  const opener = page.getByRole("button", { name: "알림", exact: true }); await opener.click();
  const modal = page.getByRole("dialog", { name: "알림 기록" }); await expect(modal).toBeFocused();
  for (const key of ["Shift+Tab", "Tab", "Tab", "Tab", "Tab", "Tab", "Tab"]) {
    await page.keyboard.press(key); expect(await modal.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape"); await expect(modal).toHaveCount(0); await expect(opener).toBeFocused();
});
