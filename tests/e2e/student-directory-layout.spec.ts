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
    await expect(spreadsheet).toHaveAttribute("aria-pressed", "true");
    if (viewport.width === 1280) {
      await page.getByRole("button", { name: "왼쪽 메뉴 접기" }).press("Enter");
      await page.getByRole("button", { name: "왼쪽 메뉴 펼치기" }).press("Enter");
    }
    expect(await grade.getByRole("option").evaluateAll(options => options.map(option => option.getAttribute("value")))).toEqual(["", "초등", "중등", "고등", "대1", "대2", "대3", "대4"]);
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

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 재원생을 먼저 조회하고 퇴원생과 전체 상태를 구분한다`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    await page.route("**/api/v1/students?*", route => {
      const status = new URL(route.request().url()).searchParams.get("status");
      const items = ["ACTIVE", "WITHDRAWN"].map((value, index) => ({
        studentId: 4 + index, name: "예시학생" + (index + 1), grade: "초5", status: value,
        primaryGuardianRelationId: null, primaryGuardianId: null, primaryGuardianName: null, primaryGuardianPhone: null,
        activeEnrollments: [], progressSummaries: [], feedbackStatus: "DRAFT", latestMemo: null,
      })).filter(item => !status || item.status === status);
      return route.fulfill({ json: { items, page: 0, size: 20, totalElements: items.length, totalPages: 1 } });
    });
    await page.goto("/students");
    await loginAs(page, "관리자");
    await page.getByRole("button", { name: "목록", exact: true }).click();
    const filter = page.getByLabel("학생 상태 필터");
    const active = page.locator('[data-status="재원"]');
    const withdrawn = page.locator('[data-status="퇴원"]');
    await expect(filter).toHaveValue("ACTIVE");
    await expect(active).toBeVisible();
    await expect(withdrawn).toHaveCount(0);
    await filter.selectOption("WITHDRAWN");
    await expect(withdrawn).toBeVisible();
    await expect(active).toHaveCount(0);
    await filter.selectOption("");
    await expect(active).toHaveAttribute("data-tone", "done");
    await expect(withdrawn).toHaveAttribute("data-tone", "neutral");
    await page.screenshot({ path: info.outputPath("student-status.png"), fullPage: true });
    await page.getByRole("button", { name: "전체 정보", exact: true }).click();
    await expect(page.locator('tbody th:has-text("예시학생1")')).toBeVisible();
    await expect(page.locator('tbody [data-status="퇴원"]')).toBeVisible();
  });
}
