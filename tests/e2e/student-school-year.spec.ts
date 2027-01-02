import { expect, loginAs, test } from "./support/core-flow-fixture";
import { reviewCapture } from "./support/review-capture";
import { schoolGrade } from "../../src/entities/student/school-year";

test("한국 시간 기준 연초와 개학 경계에서만 예비 학년을 표시한다", () => {
  const start = new Date("2026-12-31T15:00:00Z");
  expect(schoolGrade("초5", "active", new Date(+start - 1))).toBe("초5");
  expect(schoolGrade("초6", "paused", start)).toBe("예비 중1");
  expect(schoolGrade("중3", "active", new Date("2027-02-28T14:59:59Z"))).toBe("예비 고1");
  expect(schoolGrade("고1", "active", new Date("2027-02-28T15:00:00Z"))).toBe("고1");
  expect(schoolGrade("초5", "withdrawn", start)).toBe("초5");
  expect(schoolGrade("고3", "active", start)).toBe("예비 대1");
  expect(schoolGrade("대1", "paused", start)).toBe("예비 대2");
  expect(schoolGrade("대1", "active", new Date("2027-02-28T15:00:00Z"))).toBe("대1");
  for (const grade of ["대4", "20살", "5", ""]) expect(schoolGrade(grade, "active", start)).toBe(grade);
});

for (const width of [390, 768, 1280]) {
  test(`${width}px 예비 학년을 표시해도 현재 학년으로 조회한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await page.clock.setFixedTime(new Date("2027-01-02T03:00:00Z"));
    await page.goto("/students");
    await loginAs(page, "관리자");
    const row = page.getByRole("row", { name: /샘플학생01/ }).first();
    await expect(row).toContainText("예비 초6");
    const filter = page.getByRole("combobox", { name: "학년 필터" });
    await expect(filter.locator('option[value="대1"]')).toHaveText("대1 (예비 대2)");
    await expect(filter.locator('option[value="대4"]')).toHaveText("대4");
    const gradeRequest = page.waitForRequest(req => new URL(req.url()).searchParams.get("grade") === "초등");
    await filter.selectOption("초등");
    await gradeRequest;
    await expect(filter).toHaveValue("초등");
    await expect(row).toContainText("예비 초6");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: reviewCapture(`282/students-${width}.png`), animations: "disabled" });
    await page.getByRole("button", { name: "학생 등록", exact: true }).click();
    const registration = page.getByRole("dialog", { name: "학생 등록" });
    const grade = registration.getByLabel("학년", { exact: true });
    await grade.focus();
    await expect(grade).toBeFocused();
    await grade.selectOption("대1");
    await expect(grade).toHaveValue("대1");
    expect(await registration.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: reviewCapture(`297/registration-${width}.png`), animations: "disabled" });
  });
}
