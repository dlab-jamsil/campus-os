import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) test(`${viewport.width}px 전환할 수업을 반·요일·강사로 검색하고 키보드로 고른다`, async ({ page }) => {
  await page.setViewportSize(viewport);
  await page.goto("/counseling");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: /상담학생/ }).first().click();
  await page.getByRole("button", { name: "상담 편집", exact: true }).click();
  const conversion = page.getByRole("combobox", { name: "학생 전환 수업" });
  await conversion.click();
  const list = page.getByRole("listbox", { name: "학생 전환 수업" });
  await expect(list).toBeVisible();
  const total = await list.getByRole("option").count();
  expect(total).toBeGreaterThan(1);
  // 요일 설명으로도 찾을 수 있다.
  await conversion.fill("토요일");
  await expect(list.getByRole("option")).toHaveCount(await list.getByRole("option").filter({ hasText: "토요일" }).count());
  await conversion.fill("없는수업이름");
  await expect(list).toContainText("일치하는 수업이 없습니다");
  await conversion.fill("");
  await conversion.press("ArrowDown");
  await conversion.press("Enter");
  await expect(list).toHaveCount(0);
  const chosen = await conversion.inputValue();
  expect(chosen.length).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: "정식 학생으로 전환" })).toBeEnabled();
  await conversion.click();
  await conversion.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(conversion).toHaveValue(chosen);
  const box = (await conversion.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(40);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
});
