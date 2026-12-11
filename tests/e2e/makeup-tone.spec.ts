import { expect, test } from "@playwright/test";
import { enterParent, installParentMock } from "./support/parent-fixture";

for (const width of [1280, 768, 390]) {
  test(`${width}px 예정 보강은 progress이고 완료·확인 필요 상태는 유지한다`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    await installParentMock(page);
    await page.route("**/api/v1/parent/schedule?*", route => route.fulfill({ json: {
      items: [{ key: "makeup:1", kind: "MAKEUP", timeMeaning: "START", title: "예정된 보강 수업", startsAt: "2026-12-06T04:00:00Z", endsAt: null, room: null, status: "SCHEDULED", absentDate: "2026-11-28" }], page: 0, size: 20, total: 1,
    } }));
    await enterParent(page, "/parent/schedule");
    const scheduled = page.locator('.status-badge[data-status="보강 예정"]');
    await expect(scheduled).toHaveCount(2);
    for (const badge of await scheduled.all()) {
      await expect(badge).toBeVisible();
      await expect(badge).toHaveAttribute("data-tone", "progress");
      expect(await badge.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      const sibling = badge.locator("..").locator("h3, span").first();
      const [badgeBox, siblingBox] = await Promise.all([badge.boundingBox(), sibling.boundingBox()]);
      expect(siblingBox!.x + siblingBox!.width).toBeLessThanOrEqual(badgeBox!.x);
    }
    await expect(page.locator('.status-badge[data-status="보강 완료"]')).toHaveAttribute("data-tone", "done");
    await expect(page.locator('.status-badge[data-status="일정 확인 필요"]')).toHaveAttribute("data-tone", "warn");
    await expect(page.locator('.status-badge[data-status="보강 미진행"]')).toHaveAttribute("data-tone", "neutral");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`makeup-${width}.png`), fullPage: true });
  });
}
