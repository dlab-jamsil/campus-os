import { test, expect, expectDialogFitsViewport, installAuthMock, loginAs } from "./support/core-flow-fixture";

for (const viewport of [{ width: 1280, height: 720 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
  test(`학기 관리가 선택기 옆에 보이고 편집·복제·삭제를 찾을 수 있다 ${viewport.width}`, async ({ page }, testInfo) => {
    await page.unroute("**/api/v1/**");
    const mock = await installAuthMock(page, { includeSecondScheduleSemester: true });
    await page.setViewportSize(viewport); await page.goto("/schedule"); await loginAs(page, "관리자");
    if (viewport.width === 390) await page.getByRole("button", { name: "학기·보기 설정" }).click();
    const selector = page.getByLabel("조회할 시간표 선택", { exact: true });
    const manage = page.getByRole("button", { name: "학기 관리", exact: true });
    await expect(manage).toHaveAccessibleName("학기 관리");
    await expect(manage.locator("svg")).toBeVisible();
    if (viewport.width === 390) await expectDialogFitsViewport(page, page.getByRole("dialog", { name: "학기·보기 설정" }));
    const selectBox = (await selector.boundingBox())!; const buttonBox = (await manage.boundingBox())!;
    expect(Math.abs(selectBox.y - buttonBox.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(selectBox.height - buttonBox.height)).toBeLessThanOrEqual(2);
    expect(buttonBox.height).toBeGreaterThanOrEqual(viewport.width <= 760 ? 44 : 40);
    expect(buttonBox.x).toBeGreaterThanOrEqual(selectBox.x + selectBox.width);
    expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(viewport.width);
    await page.screenshot({ path: testInfo.outputPath("semester-toolbar.png"), fullPage: true });
    await selector.selectOption("102"); await manage.click();
    const dialog = page.getByRole("dialog", { name: "학기 관리", exact: true });
    await expect(dialog.getByRole("button", { name: "새 학기 만들기" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "학기 시간표 복제" })).toBeVisible();
    await expect(dialog.getByLabel("시작일", { exact: true })).toHaveValue("2027-03-01");
    await dialog.getByRole("button", { name: "학기 삭제", exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath("semester-management.png") });
    await dialog.getByRole("button", { name: "학기 삭제", exact: true }).click();
    const confirmation = page.getByRole("dialog", { name: "학기 삭제 확인" });
    await expect(confirmation).toContainText("출결 20건 · 피드백 4건");
    await expect(confirmation.getByRole("button", { name: "취소" })).toBeFocused();
    await expect(confirmation.getByRole("button", { name: "학기 삭제", exact: true })).toBeDisabled();
    await confirmation.getByRole("textbox").fill("다른 학기");
    await expect(confirmation.getByRole("button", { name: "학기 삭제", exact: true })).toBeDisabled();
    await confirmation.getByRole("textbox").fill("2027 봄학기");
    await page.screenshot({ path: testInfo.outputPath("semester-delete.png") });
    await confirmation.getByRole("button", { name: "학기 삭제", exact: true }).click();
    await expect(confirmation).toHaveCount(0);
    if (viewport.width === 390) await page.getByRole("button", { name: "학기·보기 설정" }).click();
    await expect(selector).toHaveValue("101");
    await expect(selector.getByRole("option", { name: "2027 봄학기" })).toHaveCount(0);
    expect(mock.getScheduleMutations()).toContainEqual({ path: "/api/v1/academic/semesters/102", body: { version: 0, confirmationName: "2027 봄학기" } });
  });
}

test("현재 학기는 삭제할 수 없고 학기 편집은 변경 내용을 보존한다", async ({ page }) => {
  const mock = await installAuthMock(page);
  await page.goto("/schedule"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "학기 관리", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "학기 관리", exact: true });
  await expect(dialog.getByRole("button", { name: "학기 삭제", exact: true })).toBeDisabled();
  await dialog.getByLabel("시작일", { exact: true }).fill("2026-08-08");
  await dialog.getByLabel("휴강일", { exact: true }).fill("2026-09-26");
  await dialog.getByRole("button", { name: "추가", exact: true }).click();
  await dialog.getByLabel("메모", { exact: true }).fill("학사일정 수정");
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "작성 중인 내용이 있어요" })).toBeVisible();
  await page.getByRole("button", { name: "계속 작성" }).click();
  await expect(page.getByRole("dialog", { name: "작성 중인 내용이 있어요" })).toHaveCount(0);
  await expect(dialog.getByRole("textbox", { name: "메모", exact: true })).toHaveValue("학사일정 수정");
  await dialog.getByRole("button", { name: "학기 정보 저장" }).click();
  await expect(dialog).toHaveCount(0);
  expect(mock.getScheduleMutations()).toContainEqual(expect.objectContaining({ path: "/api/v1/academic/semesters/101", body: expect.objectContaining({ startDate: "2026-08-08", excludedDates: ["2026-09-26"], memo: "학사일정 수정", version: 0 }) }));
});

test("삭제 충돌은 성공으로 표시하지 않고 최신 영향 확인 후 재시도한다", async ({ page }) => {
  const mock = await installAuthMock(page, { includeSecondScheduleSemester: true });
  let failed = false;
  await page.route("**/api/v1/academic/semesters/102", async (route) => {
    if (route.request().method() === "DELETE" && !failed) { failed = true; return route.fulfill({ status: 409, json: { message: "다른 사용자가 먼저 학기를 수정했습니다.", code: "SEMESTER_VERSION_CONFLICT" } }); }
    return route.fallback();
  });
  await page.goto("/schedule"); await loginAs(page, "관리자");
  await page.getByLabel("조회할 시간표 선택", { exact: true }).selectOption("102");
  await page.getByRole("button", { name: "학기 관리", exact: true }).click();
  await page.getByRole("button", { name: "학기 삭제", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "학기 삭제 확인" });
  await dialog.getByRole("textbox").fill("2027 봄학기");
  await dialog.getByRole("button", { name: "학기 삭제", exact: true }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "학기 삭제", exact: true })).toBeDisabled();
  expect(mock.getScheduleMutations()).toHaveLength(0);
  await dialog.getByRole("button", { name: "최신 정보 다시 확인" }).click();
  await expect(dialog.getByRole("textbox")).toHaveValue("");
  await dialog.getByRole("textbox").fill("2027 봄학기");
  await dialog.getByRole("button", { name: "학기 삭제", exact: true }).click();
  await expect(dialog).toHaveCount(0);
});

test("삭제 영향 조회에 실패하면 재시도 전까지 삭제할 수 없다", async ({ page }) => {
  await installAuthMock(page, { includeSecondScheduleSemester: true });
  let rejectPreview = true;
  await page.route("**/api/v1/academic/semesters/102/deletion-preview", async (route) => {
    if (rejectPreview) { return route.fulfill({ status: 503, json: { message: "잠시 후 다시 시도해 주세요." } }); }
    return route.fallback();
  });
  await page.goto("/schedule"); await loginAs(page, "관리자");
  await page.getByLabel("조회할 시간표 선택", { exact: true }).selectOption("102");
  await page.getByRole("button", { name: "학기 관리", exact: true }).click();
  await page.getByRole("button", { name: "학기 삭제", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "학기 삭제 확인" });
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "학기 삭제", exact: true })).toBeDisabled();
  rejectPreview = false;
  await dialog.getByRole("button", { name: "최신 정보 다시 확인" }).click();
  await expect(dialog.getByRole("textbox")).toBeVisible();
  await dialog.getByRole("button", { name: "취소" }).click();
});
