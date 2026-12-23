import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
  for (const [screen, label, count] of [
    ["messages", "문자 관리 보기", 4],
    ["schedule", "시간표 화면 방식", 3],
    ["contests", "대회 관리 보기", 2],
  ] as const) test(`${width}px ${screen} 페이지 탭의 키보드 이동과 한 줄 정렬`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    if (screen === "messages") await page.route("**/api/v1/messages/status-summary", route => route.fulfill({
      json: { needsConfirmationCount: 3, failedCount: 2, practiceMode: true, smsStub: true, alimtalkStub: true, senderNumberConfigured: false, kakaoChannelConfigured: false },
    }));
    await page.goto("/" + screen);
    await loginAs(page, "관리자");
    const list = page.getByRole("tablist", { name: label });
    const tabs = list.getByRole("tab");
    await expect(tabs).toHaveCount(count);
    if (screen === "messages") await expect(tabs.nth(1)).toHaveText("문자 기록5");
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath(`172-${screen}-${width}.png`), animations: "disabled" });
    const row = (await list.boundingBox())!;
    for (const tab of await tabs.all()) {
      const box = (await tab.boundingBox())!;
      expect(box.y).toBe(row.y);
      expect(box.height).toBe(width <= 900 ? 44 : 40);
      expect(await tab.evaluate(node => document.getElementById(node.getAttribute("aria-controls")!)?.getAttribute("aria-labelledby") === node.id)).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 390 && screen === "messages") await list.evaluate(node => node.style.maxWidth = "240px");
    await list.getByRole("tab", { selected: true }).focus();
    for (const [key, index] of [["End", count - 1], ["ArrowRight", 0], ["ArrowLeft", count - 1], ["Home", 0], ["ArrowRight", 1]] as const) {
      await page.keyboard.press(key);
      const tab = tabs.nth(index);
      await expect(tab).toBeFocused();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      await expect(list.locator('[tabindex="0"]')).toHaveCount(1);
      await expect(tab).toHaveAttribute("tabindex", "0");
      await expect(page.locator("#" + await tab.getAttribute("aria-controls"))).toBeVisible();
      const bounds = (await list.boundingBox())!;
      const active = (await tab.boundingBox())!;
      expect(active.x).toBeGreaterThanOrEqual(bounds.x - 1);
      expect(active.x + active.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
    }
    if (screen === "messages") {
      const filters = page.getByRole("group", { name: "현재 표시된 발송 결과" });
      await filters.getByRole("button", { name: /실패/ }).click();
      await expect(page.locator('[data-status="FAILED"]').first()).toBeVisible();
      await filters.getByRole("button", { name: /확인 필요/ }).click();
      await expect(page.locator('[data-status="FAILED"]')).toHaveCount(0);
    }
  });
}
