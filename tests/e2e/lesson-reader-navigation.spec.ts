import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const width of [390, 768, 1280]) test(`${width}px 학생이 목차를 검색하고 교안과 실습을 왕복한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "샘플학생01");
  const opener = page.getByRole("button", { name: "목차 열기", exact: true });
  await opener.click();
  const search = page.getByRole("searchbox", { name: "챕터·페이지 검색" });
  await search.fill("찾을 수 없는 페이지");
  await expect(page.getByRole("status").filter({ hasText: "검색 결과가 없습니다." })).toBeVisible();
  await search.fill("객체지향");
  await expect(page.getByRole("navigation", { name: "교안 챕터와 페이지" }).getByRole("button").first()).toBeVisible();
  if (width <= 900) {
    await page.keyboard.press("Escape");
    await expect(opener).toBeFocused();
    const controls = page.getByRole("group", { name: "학습 영역" });
    await controls.getByRole("button", { name: "실습" }).click();
    const editor = page.locator(".cm-content[contenteditable=true]").first();
    await editor.fill("print(1729)");
    await controls.getByRole("button", { name: "교안" }).click();
    await expect(page.getByRole("region", { name: "교안 설명" })).toBeVisible();
    await controls.getByRole("button", { name: "실습" }).click();
    await expect(editor).toContainText("1729");
  } else {
    await expect(page.getByRole("region", { name: "교안 설명" })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "문제 풀이" })).toBeVisible();
  }
});
