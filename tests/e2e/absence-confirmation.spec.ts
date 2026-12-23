import type { Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { installTeacherHomeMock } from "./support/teacher-home-mock";

async function checkConfirmation(page: Page, name: string, date: string, width: number, confirmLabel: string) {
  const dialog = page.getByRole("dialog", { name: `${name} 학생을 결석으로 기록할까요?` });
  await expect(dialog.getByText(`${name} 학생을 결석으로 기록할까요?`, { exact: true })).toHaveCSS("word-break", "keep-all");
  await expect(dialog).toContainText(`Python C1 · ${date} 10:00`);
  await expect(dialog).toContainText("보강 대상으로 등록됩니다.");
  const cancel = dialog.getByRole("button", { name: "취소" });
  const confirm = dialog.getByRole("button", { name: confirmLabel, exact: true });
  await expect(cancel).toBeFocused();
  await cancel.click({ trial: true });
  await expect(dialog).toBeInViewport({ ratio: 1 });
  const left = (await cancel.boundingBox())!;
  const right = (await confirm.boundingBox())!;
  expect(left.y).toBe(right.y);
  expect(left.height).toBe(right.height);
  expect(left.height).toBeGreaterThanOrEqual(width <= 900 ? 44 : 40);
  expect(left.x + left.width).toBeLessThan(right.x);
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  if (process.env.ATTENDANCE_CAPTURE) await page.screenshot({ path: test.info().outputPath("confirmation.png"), animations: "disabled" });
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  return confirm;
}

for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
  test.describe(`${width}px`, () => {
    test.use({ hasTouch: width <= 900, viewport: { width, height } });

    test(`관리자 개별 결석 확인과 출석 즉시 저장`, async ({ page }) => {
      await page.unroute("**/api/v1/**");
      const mock = await installAuthMock(page);
      await page.goto("/attendance");
      await loginAs(page, "관리자");
      const group = page.getByRole("group", { name: "샘플학생01 출결 상태" });
      const absent = group.getByRole("button", { name: "결석" });
      await absent.click();
      const [, month, day] = mock.getAttendanceDates().at(-1)!.split("-");
      const confirm = await checkConfirmation(page, "샘플학생01", `${Number(month)}/${Number(day)}`, width, "결석 기록");
      expect(mock.getAttendanceMutations()).toHaveLength(0);
      await group.getByRole("button", { name: "출석" }).click();
      await expect(group.getByRole("button", { name: "출석" })).toHaveAttribute("aria-pressed", "true");
      await absent.click();
      await confirm.click();
      await expect(page.getByText("샘플학생01 학생을 결석으로 기록했어요.")).toBeVisible();
      expect(mock.getAttendanceMutations().map(item => item.status)).toEqual(["PRESENT", "ABSENT"]);
    });

    test("수업 관리에서 결석 취소와 확정, 출석 즉시 저장과 같은 상태 재요청 방지", async ({ page }) => {
      await page.unroute("**/api/v1/**");
      const mock = await installAuthMock(page);
      await page.goto("/dashboard");
      await loginAs(page, "Young 강사");
      await page.getByRole("button", { name: "수업 관리", exact: true }).first().click();
      const journal = page.getByRole("dialog", { name: "Python C1 수업 관리" });
      const absent = journal.getByRole("button", { name: "결석", exact: true });
      const present = journal.getByRole("button", { name: "출석", exact: true });
      await absent.click();
      const [, month, day] = mock.getAttendanceDates().at(-1)!.split("-");
      const confirm = await checkConfirmation(page, "샘플학생01", `${Number(month)}/${Number(day)}`, width, "결석 기록");
      expect(mock.getAttendanceMutations()).toHaveLength(0);
      await present.click();
      await expect(present).toHaveAttribute("aria-pressed", "true");
      await present.click();
      await absent.click();
      await confirm.click();
      await expect(absent).toHaveAttribute("aria-pressed", "true");
      expect(mock.getAttendanceMutations().map(item => item.status)).toEqual(["PRESENT", "ABSENT"]);
    });

    test(`강사 결석 확인 취소 후 선택 유지와 저장`, async ({ page }) => {
      const mock = await installTeacherHomeMock(page, { bothUnconfirmed: true });
      await page.goto("/dashboard");
      await loginAs(page, "Young 강사");
      await page.getByRole("button", { name: "출결 확인", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Python C1 출결 확인" });
      const save = dialog.getByRole("button", { name: "출결 저장", exact: true });
      await dialog.getByRole("group", { name: "이서윤 출결" }).getByRole("button", { name: "결석" }).click();
      const later = (await dialog.getByRole("button", { name: "나중에" }).boundingBox())!;
      const primary = (await save.boundingBox())!;
      expect(primary.y).toBe(later.y);
      expect(primary.height).toBe(later.height);
      expect(primary.height).toBeGreaterThanOrEqual(width <= 900 ? 44 : 40);
      await page.screenshot({ path: test.info().outputPath(`draft-${width}.png`), animations: "disabled" });
      await save.click();
      const confirmation = page.getByRole("dialog", { name: "이서윤 학생을 결석으로 기록할까요?" });
      await expect(confirmation).toBeVisible();
      await expect(dialog.getByText("저장 안 한 변경 1건")).toBeVisible();
      await expect(confirmation).not.toContainText("출석·지각 변경");
      await confirmation.getByRole("button", { name: "취소" }).click();
      await dialog.getByRole("group", { name: "샘플학생01 출결" }).getByRole("button", { name: "출석" }).click();
      await save.click();
      await expect(confirmation).toContainText("출석·지각 변경 1건도 함께 저장됩니다.");
      const confirm = await checkConfirmation(page, "이서윤", "8/22", width, "출결 저장");
      expect(mock.attendanceWrites).toHaveLength(0);
      await save.click();
      await confirm.click();
      await expect(dialog.getByText(/출결 2건을 저장/)).toBeFocused();
      await expect(dialog.getByText("출석 1 · 지각 0 · 결석 1 · 미확인 0 / 2명")).toBeVisible();
      await expect(dialog.getByText(/저장 안 한 변경/)).toHaveCount(0);
      await page.screenshot({ path: test.info().outputPath(`saved-${width}.png`), animations: "disabled" });
      expect(mock.attendanceWrites).toMatchObject([{ status: "PRESENT", items: [{ enrollmentId: 46008 }] }, { status: "ABSENT", items: [{ enrollmentId: 46018 }] }]);
    });
  });
}

test("강사가 출석만 저장하면 결석 확인 없이 저장한다", async ({ page }) => {
  const mock = await installTeacherHomeMock(page);
  await page.goto("/dashboard");
  await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "출결 확인", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Python C1 출결 확인" });
  await dialog.getByRole("button", { name: "출석", exact: true }).click();
  await dialog.getByRole("button", { name: "출결 저장", exact: true }).click();
  await expect(dialog.getByText(/출결 1건을 저장/)).toBeVisible();
  expect(mock.attendanceWrites).toMatchObject([{ status: "PRESENT", items: [{ enrollmentId: 46018 }] }]);
});
