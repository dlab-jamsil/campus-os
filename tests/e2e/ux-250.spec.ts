import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("요약에서 연 출결의 날짜는 변경·새로고침·뒤로가기에도 URL과 일치한다", async ({ page }) => {
  await page.goto("/"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: /미도착 · 지각/ }).click();
  await expect(page.getByLabel("출결 상태 필터", { exact: true })).toHaveValue("미도착·지각");
  await page.getByLabel("출결 날짜", { exact: true }).fill("2026-08-24");
  await expect(page).toHaveURL(/date=2026-08-24/);
  await expect(page.getByLabel("출결 날짜", { exact: true })).toHaveValue("2026-08-24");
  await page.reload(); await expect(page.getByLabel("출결 날짜", { exact: true })).toHaveValue("2026-08-24");
  await page.goBack(); await expect(page.getByLabel("출결 날짜", { exact: true })).toHaveValue("2026-08-25");
});
