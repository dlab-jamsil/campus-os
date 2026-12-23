import { discardPrompts } from "../../src/shared/ui/discardPrompts";
import { installTeacherHomeMock } from "./support/teacher-home-mock";
import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installMessages } from "./support/messaging-follow-up-fixture";

for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
  for (const route of ["contests", "messages", "counseling"]) test(`${route} 메뉴 이동과 입력 복귀 ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    if (route === "messages") await installMessages(page);
    await page.goto("/" + route);
    await loginAs(page, "관리자");
    if (route === "contests") await page.getByRole("button", { name: "새 대회", exact: true }).click();
    if (route === "counseling") {
      if (width <= 900) await page.getByTestId("counseling-page").locator(":scope > article").first().locator(".selected-row").first().click();
      await page.getByTestId("counseling-detail").getByRole("button", { name: "상담 수정" }).click();
    }
    const field = page.getByLabel(route === "contests" ? "대회명" : route === "messages" ? "제목" : "상담 메모 입력", { exact: true });
    const original = await field.inputValue();
    await field.fill("작성 중");
    await page.screenshot({ path: info.outputPath(`${route}-${width}.png`), animations: "disabled" });
    const navigate = async () => {
      const link = page.locator('a[href="/dashboard"]').first();
      if (!await link.isVisible()) await page.getByRole("button", { name: "메뉴 열기" }).click();
      await link.click();
    };
    await navigate();
    const keep = page.getByRole("button", { name: "계속 작성" });
    await expect(keep).toBeFocused();
    const prompt = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
    await expect(prompt).toHaveAccessibleDescription("이동하면 입력한 내용이 사라져요.");
    await expect(prompt.getByRole("button", { name: "이동하기" })).toBeVisible();
    await expect(page.locator(".icon-tooltip:visible")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`nav-${route}-${width}.png`), animations: "disabled" });
    await keep.click();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("작성 중");
    await field.fill(original);
    await navigate();
    await expect(page).toHaveURL(/dashboard/);
  });

  test(`수업 관리 학생 변경 전 메모 보호 ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await installTeacherHomeMock(page);
    await page.goto("/");
    await loginAs(page, "Young 강사");
    await page.getByRole("button", { name: "수업 관리", exact: true }).first().click();
    const dialog = page.getByRole("dialog", { name: "Python C1 수업 관리" });
    await dialog.getByRole("tab", { name: "학생 메모" }).click();
    const students = dialog.getByRole("button", { name: "메모", exact: true });
    await students.first().click();
    const field = dialog.locator("textarea");
    await field.fill("작성 중");
    await students.first().click();
    await expect(field).toHaveValue("작성 중");
    await students.nth(1).click();
    const prompt = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
    await expect(prompt).toHaveAccessibleDescription("다른 학생을 고르면 작성 중인 메모가 사라져요.");
    await expect(page.locator(".icon-tooltip:visible")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`change-student-${width}.png`), animations: "disabled" });
    await prompt.getByRole("button", { name: "계속 작성" }).click();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("작성 중");
    const selected = dialog.locator('[role=row][aria-current=true]');
    await expect(selected.locator("strong")).toHaveText("샘플학생01");
    await expect(selected.locator("strong")).toBeInViewport({ ratio: 1 });
    await expect(students.first()).toBeInViewport({ ratio: 1 });
    await expect(field).toBeInViewport({ ratio: 0.95 });
    await page.screenshot({ path: info.outputPath(`journal-${width}.png`), animations: "disabled" });
    await students.nth(1).click();
    await prompt.getByRole("button", { name: "메모 버리기" }).click();
    await expect(selected).toContainText("이서윤");
    await expect(field).toHaveValue("");
    await field.fill("취소할 메모");
    await dialog.getByRole("button", { name: "취소", exact: true }).click();
    await expect(prompt).toHaveAccessibleDescription("닫으면 입력한 내용이 사라져요.");
    await prompt.getByRole("button", { name: "닫기" }).click();
    await expect(field).toHaveCount(0);
  });
}

for (const template of [false, true]) test(`${template ? "템플릿" : "공지"} 작성 중 브라우저 뒤로 가기`, async ({ page }) => {
  if (template) await installMessages(page);
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.locator(template ? 'a[href="/messages"]' : 'a[href="/dashboard"]').first().click();
  if (template) await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  await page.getByRole("button", { name: template ? "템플릿 추가" : "공지 등록", exact: true }).click();
  const field = page.getByRole("dialog").getByLabel(template ? "이름" : "제목", { exact: true });
  await field.fill("작성 중");
  await page.evaluate(() => history.back());
  const prompt = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
  await prompt.getByRole("button", { name: "계속 작성" }).click();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("작성 중");
  await page.evaluate(() => history.back());
  await prompt.getByRole("button", { name: "이동하기" }).click();
  // 문자 탭은 기록에 남으므로 템플릿에서 뒤로 가면 문자 첫 탭으로 돌아간다.
  await expect(page).toHaveURL(template ? /\/messages$/ : /students/);
});

test("메모를 제외한 저장 확인 문구는 저장 범위를 명시한다", () => {
  expect(discardPrompts.saveWithoutMemo).toEqual({
    description: "수업 정보만 저장하고 작성 중인 메모는 버려요.",
    confirmLabel: "메모 버리고 저장",
  });
});
