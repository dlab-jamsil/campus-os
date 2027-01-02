import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1280, height: 720 }]) {
  test.describe(`운영 화면 ${viewport.width}px`, () => {
    test.use({ viewport });

    test("보강 필터와 오늘 출결 탭을 새로고침해도 유지한다", async ({ page }, testInfo) => {
      await page.goto("/attendance?date=2026-08-25");
      await loginAs(page, "관리자");
      const today = page.getByRole("tab", { name: "오늘 출결" });
      const makeup = page.getByRole("tab", { name: /보강 관리/ });
      await makeup.click();
      const scheduled = page.getByRole("group", { name: "보강 상태" }).getByRole("button", { name: /예정/ });
      await scheduled.click();
      await expect(scheduled).toHaveAttribute("aria-pressed", "true");
      await page.reload();
      await expect(scheduled).toHaveAttribute("aria-pressed", "true");
      await today.click();
      await expect(page).toHaveURL(/\/attendance\?date=2026-08-25$/);
      await page.reload();
      await expect(today).toHaveAttribute("aria-selected", "true");
      await expect(page.getByLabel("출결 날짜")).toHaveValue("2026-08-25");
      await page.screenshot({ path: testInfo.outputPath("attendance.png") });
    });

    test("강사 가능 요일을 바꾼 뒤 같은 행의 시작 시각으로 이동한다", async ({ page }, testInfo) => {
      await page.goto("/instructors");
      await loginAs(page, "관리자");
      await page.getByRole("button", { name: /Young.*young/ }).click();
      await page.getByRole("button", { name: "프로필 편집" }).click();
      await page.getByRole("button", { name: "시간 추가" }).click();
      const days = page.getByLabel(/^가능 요일 /);
      const index = await days.count();
      const day = days.last();
      await day.focus();
      await day.selectOption("THURSDAY");
      await expect(day).toBeFocused();
      await expect(day).toHaveValue("THURSDAY");
      await page.keyboard.press("Tab");
      await expect(page.getByLabel(`시작 시각 ${index}`, { exact: true })).toBeFocused();
      await page.screenshot({ path: testInfo.outputPath("instructors.png") });
    });

    test("학생 수업 변경 창의 이름이 표시 제목과 같다", async ({ page }, testInfo) => {
      await page.goto("/students");
      await loginAs(page, "관리자");
      await page.getByRole("button", { name: "목록", exact: true }).click();
      await page.getByRole("row", { name: /샘플학생01/ }).click();
      await page.getByRole("tab", { name: "수업·기록" }).click();
      await page.getByRole("button", { name: /수업 변경$/ }).first().click();
      const title = "샘플학생01 수업 변경";
      const dialog = page.getByRole("dialog", { name: title, exact: true });
      await expect(dialog.getByText(title, { exact: true })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath("students.png") });
    });
  });
}
