import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { installLifecycleMock } from "./support/student-lifecycle-fixture";

// 작성 중 판정은 창마다 따로 한다. 다른 편집기에 작성 중인 내용이 있어도 고치지 않은 창은 바로 닫히고,
// 화면 이동은 작성 중인 편집기가 하나라도 있으면 막는다.
for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) test(`고치지 않은 창은 다른 편집기의 작성 내용과 상관없이 닫힌다 ${width}`, async ({ page }, info) => {
  await page.setViewportSize({ width, height });
  await page.unroute("**/api/v1/**");
  await installAuthMock(page);
  await installLifecycleMock(page);
  await page.goto("/students?student=4&view=profile");
  await loginAs(page, "관리자");
  await page.getByRole("navigation", { name: "학생 프로필 탭" }).getByRole("button", { name: "피드백", exact: true }).click();
  await page.getByRole("button", { name: "별도 연락 기록", exact: true }).click();
  const feedback = page.getByLabel("별도 연락 내용");
  await feedback.fill("작성 중인 피드백");

  const prompt = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
  const openPause = async () => {
    await page.getByRole("button", { name: "휴원 등록", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "샘플학생01 학생 휴원 등록" });
    await expect(dialog).toBeVisible();
    return dialog;
  };

  // 고치지 않은 휴원 창: 닫기 버튼과 Esc 모두 확인 없이 닫힌다.
  let dialog = await openPause();
  await page.screenshot({ path: info.outputPath(`untouched-window-${width}.png`), animations: "disabled" });
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(prompt).toHaveCount(0);
  dialog = await openPause();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(prompt).toHaveCount(0);
  await expect(feedback).toHaveValue("작성 중인 피드백");

  // 휴원 창에 작성한 내용이 있으면 닫기 전에 확인한다.
  dialog = await openPause();
  await dialog.getByLabel("사유").fill("가족 여행");
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await expect(prompt).toHaveAccessibleDescription("닫으면 입력한 내용이 사라져요.");
  await page.screenshot({ path: info.outputPath(`dirty-window-${width}.png`), animations: "disabled" });
  await prompt.getByRole("button", { name: "계속 작성" }).click();
  await expect(dialog.getByLabel("사유")).toHaveValue("가족 여행");
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await prompt.getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toBeHidden();
  await expect(feedback).toHaveValue("작성 중인 피드백");

  // 프로필 탭 이동과 메뉴 이동은 피드백 작성 내용 때문에 계속 막힌다.
  await page.getByRole("navigation", { name: "학생 프로필 탭" }).getByRole("button", { name: "개요", exact: true }).click();
  await expect(prompt).toBeVisible();
  await prompt.getByRole("button", { name: "계속 작성" }).click();
  await expect(feedback).toHaveValue("작성 중인 피드백");
  const link = page.locator('a[href="/dashboard"]').first();
  if (!await link.isVisible()) await page.getByRole("button", { name: "메뉴 열기" }).click();
  await link.click();
  await expect(prompt).toHaveAccessibleDescription("이동하면 입력한 내용이 사라져요.");
  await prompt.getByRole("button", { name: "계속 작성" }).click();
  await expect(page).toHaveURL(/students/);
  await expect(feedback).toHaveValue("작성 중인 피드백");
});

test("두 창 모두 작성 중이면 닫은 창의 내용만 버리고 다른 초안은 유지한다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.unroute("**/api/v1/**");
  await installAuthMock(page);
  await installLifecycleMock(page);
  await page.goto("/students?student=4&view=profile");
  await loginAs(page, "관리자");
  await page.getByRole("navigation", { name: "학생 프로필 탭" }).getByRole("button", { name: "피드백", exact: true }).click();
  await page.getByRole("button", { name: "별도 연락 기록", exact: true }).click();
  const feedback = page.getByLabel("별도 연락 내용");
  await feedback.fill("작성 중인 피드백");
  const prompt = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });

  await page.getByRole("button", { name: "휴원 등록", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "샘플학생01 학생 휴원 등록" });
  await dialog.getByLabel("사유").fill("가족 여행");
  await page.keyboard.press("Escape");
  await expect(prompt).toHaveAccessibleDescription("닫으면 입력한 내용이 사라져요.");
  await prompt.getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toBeHidden();
  await expect(prompt).toHaveCount(0);
  await expect(feedback).toHaveValue("작성 중인 피드백");

  // 다시 연 휴원 창은 버린 사유 없이 열리고, 고치지 않았으므로 바로 닫힌다.
  await page.getByRole("button", { name: "휴원 등록", exact: true }).click();
  await expect(dialog.getByLabel("사유")).toHaveValue("");
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(prompt).toHaveCount(0);

  // 남은 피드백 초안은 여전히 화면 이동을 막는다.
  await page.locator('a[href="/dashboard"]').first().click();
  await expect(prompt).toHaveAccessibleDescription("이동하면 입력한 내용이 사라져요.");
  await prompt.getByRole("button", { name: "계속 작성" }).click();
  await expect(feedback).toHaveValue("작성 중인 피드백");
});
