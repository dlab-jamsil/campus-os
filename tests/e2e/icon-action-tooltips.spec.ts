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
  // 다음 행 동작(사용 안 함)도 아이콘 버튼이므로 수정 툴팁은 닫히고 다음 버튼의 툴팁 하나만 남는다.
  await expect(tooltip(page)).toHaveCount(1);
  await expect(tooltip(page)).toHaveText(/ 사용 안 함$/);
  await page.keyboard.press("Escape");
  await expect(tooltip(page)).toHaveCount(0);

  await edit.click();
  await expect(tooltip(page)).toHaveCount(0);
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("390px에서는 아이콘 버튼의 터치 영역이 44px이고 시각 크기와 터치 호버 동작은 유지한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installAuthMock(page);
  await page.goto("/certifications");
  await loginAs(page, "관리자");

  // 헤더 높이 계약을 지키도록 알림 버튼은 시각 40px 그대로 두고 ::before로 44px를 누를 수 있게 한다.
  const bell = page.getByRole("button", { name: "알림", exact: true });
  const bellBox = (await bell.boundingBox())!;
  expect(bellBox.height).toBe(40);
  expect(bellBox.width).toBe(40);
  const hitArea = await bell.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const hits = (x: number, y: number) => node.contains(document.elementFromPoint(x, y));
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    return { top: hits(cx, cy - 21.5), bottom: hits(cx, cy + 21.5), left: hits(cx - 21.5, cy), right: hits(cx + 21.5, cy) };
  });
  expect(hitArea).toEqual({ top: true, bottom: true, left: true, right: true });

  const edit = page.getByRole("table", { name: "자격증 관리 목록" }).getByRole("button", { name: /수정$/ }).first();
  await edit.scrollIntoViewIfNeeded();
  expect((await edit.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await edit.dispatchEvent("pointerover", { pointerType: "touch", bubbles: true });
  await expect(tooltip(page)).toHaveCount(0);
  await edit.dispatchEvent("pointerover", { pointerType: "mouse", bubbles: true });
  await expect(tooltip(page)).toBeVisible();
});

test("모달 자동 포커스로는 툴팁을 열지 않아 첫 Esc가 모달을 닫고, Tab으로 연 툴팁은 첫 Esc가 툴팁만 닫는다", async ({ page }) => {
  await installAuthMock(page);
  await page.goto("/certifications");
  await loginAs(page, "관리자");

  const table = page.getByRole("table", { name: "자격증 관리 목록" });
  const edit = table.getByRole("button", { name: /수정$/ }).first();
  await table.getByRole("button", { name: "과정 연결" }).first().focus();
  await page.keyboard.press("Tab");
  await expect(edit).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const close = dialog.getByRole("button", { name: "닫기", exact: true });
  // 모달이 프로그램으로 포커스를 옮겨도 툴팁은 열리지 않는다.
  await close.focus();
  await expect(tooltip(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await edit.click();
  await expect(dialog).toBeVisible();
  await page.mouse.move(0, 0);
  const field = dialog.getByRole("textbox").first();
  await field.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(close).toBeFocused();
  await expect(tooltip(page)).toHaveText("닫기");
  await page.keyboard.press("Escape");
  await expect(tooltip(page)).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
