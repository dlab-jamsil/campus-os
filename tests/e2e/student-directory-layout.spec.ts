import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 재원생 목록의 보기 전환, 등록, 검색을 구분한다`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/students");
    await loginAs(page, "관리자");

    const group = page.getByRole("group", { name: "학생 목록 보기 방식" });
    const list = group.getByRole("button", { name: "목록", exact: true });
    const spreadsheet = group.getByRole("button", { name: "전체 정보" });
    const register = page.getByRole("button", { name: "학생 등록", exact: true });
    const search = page.getByRole("textbox", { name: "학생 검색" });
    const grade = page.getByRole("combobox", { name: "학년 필터" });
    const status = page.getByRole("combobox", { name: "학생 상태 필터" });
    await expect(list).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("row", { name: /샘플학생01/ })).toBeVisible();

    const actionsBox = (await group.boundingBox())!;
    const registerBox = (await register.boundingBox())!;
    const searchBox = (await search.boundingBox())!;
    const gradeBox = (await grade.boundingBox())!;
    const statusBox = (await status.boundingBox())!;
    expect(registerBox.x).toBeGreaterThanOrEqual(actionsBox.x + actionsBox.width + 8);
    expect(registerBox.y).toBeCloseTo(actionsBox.y, 0);
    expect(searchBox.y).toBeGreaterThan(registerBox.y + registerBox.height);
    expect(statusBox.y).toBeCloseTo(gradeBox.y, 0);
    if (viewport.width === 390) {
      expect(gradeBox.y).toBeGreaterThan(searchBox.y + searchBox.height);
      expect(registerBox.height).toBeGreaterThanOrEqual(44);
    } else {
      expect(gradeBox.y).toBeCloseTo(searchBox.y, 0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("student-directory.png"), animations: "disabled" });

    await list.focus();
    await page.keyboard.press("Tab");
    await expect(spreadsheet).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(register).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(search).toBeFocused();
    await spreadsheet.click();
    await expect(spreadsheet).toHaveAttribute("aria-pressed", "true");
    await list.click();
    await register.click();
    await expect(page.getByRole("dialog", { name: "학생 등록", exact: true })).toBeVisible();
  });
}

test("메뉴를 옮겼다 돌아오면 학생 검색을 비운다", async ({ page }) => {
  await page.goto("/students");
  await loginAs(page, "관리자");
  const search = page.getByRole("textbox", { name: "학생 검색" });
  await search.fill("샘플");
  await page.getByRole("link", { name: "대시보드", exact: true }).click();
  await page.getByRole("link", { name: "학생 관리", exact: true }).click();
  await expect(search).toHaveValue("");
});
