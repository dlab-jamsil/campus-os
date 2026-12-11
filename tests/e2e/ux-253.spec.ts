import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("운영기록은 Enter 줄바꿈·한글 조합을 유지하고 실패 후 한 번만 재저장한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page); let posts = 0; let release: () => void = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/v1/operation-logs", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    posts++; if (posts === 1) return route.fulfill({ status: 503, json: { message: "일시적인 저장 실패" } });
    await held; return route.fallback();
  });
  await page.goto("/operations"); await loginAs(page, "관리자");
  const input = page.getByLabel("공유할 내용"); await input.fill("첫 줄"); await input.press("Enter");
  await expect(input).toHaveValue("첫 줄\n");
  await expect(page.getByRole("button", { name: "알림 닫기", exact: true })).toHaveCount(0); expect(posts).toBe(0);
  await input.dispatchEvent("keydown", { key: "Enter", ctrlKey: true, isComposing: true }); expect(posts).toBe(0);
  await input.press("Control+Enter"); await expect(page.getByText(/입력 내용은 유지했습니다/)).toBeVisible();
  await expect(input).toHaveValue("첫 줄\n");
  await expect(page.getByRole("button", { name: "알림 닫기", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "공유 내용 저장" }).click(); await expect(input).toBeDisabled();
  await input.dispatchEvent("keydown", { key: "Enter", ctrlKey: true });
  expect(posts).toBe(2); release(); await expect(input).toHaveValue("");
  expect(mock.getOperationMutations()).toHaveLength(1);
});
