import type { Locator } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";

async function expectSameControlBox(controls: Locator[], height: number) {
  for (const control of controls) {
    await expect(control).toBeVisible();
    expect(Math.round((await control.boundingBox())!.height)).toBe(height);
    await expect(control).toHaveCSS("border-radius", "6px");
    await expect(control).toHaveCSS("border-top-color", "rgb(134, 141, 151)");
  }
}

test("1280px 운영 폼의 입력창과 선택 상자는 같은 높이·테두리·모서리를 쓴다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await expectSameControlBox([
    page.getByPlaceholder("학생명, 보호자, 과정 검색"),
    page.getByRole("combobox", { name: "학년 필터", exact: true }),
    page.getByRole("combobox", { name: "학생 상태 필터", exact: true }),
  ], 40);

  await page.getByRole("button", { name: "학생 등록" }).click();
  const dialog = page.getByRole("dialog", { name: "학생 등록" });
  await expectSameControlBox([
    dialog.getByLabel("학생명", { exact: true }),
    dialog.getByLabel("학년", { exact: true }),
    dialog.getByLabel("학교", { exact: true }),
    dialog.getByLabel("최초 반", { exact: true }),
  ], 40);
  await dialog.getByRole("button", { name: "취소" }).click();

  await page.goto("/schedule");
  await expectSameControlBox([page.getByRole("combobox").first()], 40);
});

test("390px 운영 목록의 검색 도구는 터치 높이를 유지한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await expectSameControlBox([
    page.getByPlaceholder("학생명, 보호자, 과정 검색"),
    page.getByRole("combobox", { name: "학년 필터", exact: true }),
    page.getByRole("combobox", { name: "학생 상태 필터", exact: true }),
  ], 44);
});
