import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

const tooltip = (page: import("@playwright/test").Page) => page.locator(".icon-tooltip");

test("반복 행의 아이콘 버튼은 접근성 이름과 같은 툴팁을 호버·키보드 포커스에서 보이고 Esc로 닫는다", async ({ page }) => {
  await installAuthMock(page);
  await page.goto("/certifications");
  await loginAs(page, "관리자");

  const table = page.getByRole("table", { name: "자격증 관리 목록" });
  const firstRow = table.getByRole("row").nth(1);
  const edit = firstRow.getByRole("button", { name: /수정$/ });
  await expect(edit).toBeVisible();
  const label = await edit.getAttribute("aria-label");
  expect(label).toMatch(/^.+ 수정$/);
  await expect(edit).not.toHaveAttribute("title", /.*/);
  await expect(edit).not.toHaveAttribute("aria-describedby", /.*/);
  await expect(edit.locator("svg")).toHaveAttribute("aria-hidden", "true");

  const box = await edit.boundingBox();
  expect(box!.height).toBe(40);
  expect(box!.width).toBe(40);

  await expect(tooltip(page)).toHaveCount(0);
  await edit.hover();
  await expect(tooltip(page)).toHaveText(label!);
  await expect(tooltip(page)).toBeVisible();
  // 같은 문구는 이름과 중복 낭독되지 않도록 숨긴다.
  await expect(tooltip(page)).toHaveAttribute("aria-hidden", "true");
  await expect(edit).not.toHaveAttribute("aria-describedby", /.*/);
  const bubble = await tooltip(page).boundingBox();
  expect(bubble!.y + bubble!.height).toBeLessThanOrEqual(box!.y);
  await page.mouse.move(0, 0);
  await expect(tooltip(page)).toHaveCount(0);

  await edit.hover();
  await expect(tooltip(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip(page)).toHaveCount(0);
  await page.mouse.move(0, 0);

  await firstRow.getByRole("button", { name: "과정 연결" }).focus();
  await page.keyboard.press("Tab");
  await expect(edit).toBeFocused();
  await expect(tooltip(page)).toHaveText(label!);
  await page.keyboard.press("Escape");
  await expect(tooltip(page)).toHaveCount(0);
  await expect(edit).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(tooltip(page)).toHaveCount(0);

  await edit.click();
  await expect(tooltip(page)).toHaveCount(0);
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("390px에서는 아이콘 버튼 터치 영역이 44px이고 터치 호버로는 툴팁이 뜨지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installAuthMock(page);
  await page.goto("/certifications");
  await loginAs(page, "관리자");

  const edit = page.getByRole("table", { name: "자격증 관리 목록" }).getByRole("button", { name: /수정$/ }).first();
  await edit.scrollIntoViewIfNeeded();
  const box = await edit.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await edit.dispatchEvent("pointerover", { pointerType: "touch", bubbles: true });
  await expect(tooltip(page)).toHaveCount(0);
  await edit.dispatchEvent("pointerover", { pointerType: "mouse", bubbles: true });
  await expect(tooltip(page)).toBeVisible();
});
