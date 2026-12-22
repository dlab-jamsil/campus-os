import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

for (const width of [390, 768, 1280]) {
  test(`${width}px 실패 기록 삭제와 복원은 발송 상태를 변경하지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : 844 });
    await page.unroute("**/api/v1/**");
    const mock = await installAuthMock(page, { countMessageFailures: true });
    await page.goto("/messages");
    await loginAs(page, "관리자");
    const history = page.getByRole("tab", { name: /문자 기록/ });
    await history.click();
    const remove = page.getByRole("button", { name: "목록에서 삭제" });
    const retry = page.getByRole("button", { name: "다시 보내기", exact: true });
    await expect(remove).toBeVisible();
    await remove.scrollIntoViewIfNeeded();
    const box = (await remove.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y).toBeCloseTo((await retry.boundingBox())!.y, 0);
    const count = (n: number) => page.locator(`[aria-label="실패 ${n}건"]`).first();
    await expect(count(1)).toBeAttached();
    await remove.focus();
    await remove.press("Enter");
    await expect(count(1)).toHaveCount(0);
    await expect(retry).toHaveCount(0);
    const deleted = page.getByText("목록에서 삭제한 실패 기록 1건");
    await expect(deleted).toBeVisible();
    await expect(page.getByRole("heading", { name: "발송 기록", exact: true })).toBeFocused();
    if (width === 1280) {
      await page.goto("/dashboard");
      await expect(page.getByRole("heading", { name: /대시보드/ }).first()).toBeVisible();
      await expect(count(1)).toHaveCount(0);
      await page.goto("/messages");
    } else {
      await page.reload();
    }
    await history.click();
    await deleted.click();
    await page.getByRole("button", { name: "복원", exact: true }).click();
    await expect(retry).toBeVisible();
    await expect(remove).toBeFocused();
    await expect(page.getByText("실패 기록을 복원했습니다.")).toBeAttached();
    await expect(deleted).toHaveCount(0);
    await expect(count(1)).toBeAttached();
    expect(mock.getMessageMutations()).toEqual([]);
  });
}
