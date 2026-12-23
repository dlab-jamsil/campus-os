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
    await keep.click();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("작성 중");
    await field.fill(original);
    await navigate();
    await expect(page).toHaveURL(/dashboard/);
  });

  for (const journal of [false, true]) test(`${journal ? "수업 관리" : "시간표 칸"} 학생 변경 전 메모 보호 ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto("/login");
    await page.evaluate(async journal => {
      const path = "/tests/e2e/support/memo-editors.tsx";
      (await import(path)).mount(journal);
    }, journal);
    await page.getByRole("tab", { name: /학생 메모/ }).click();
    const students = journal ? page.getByRole("button", { name: "메모", exact: true }) : page.locator(".class-student-memo-list button");
    await students.first().click();
    const field = page.locator("textarea");
    await field.fill("작성 중");
    await students.first().click();
    await expect(field).toHaveValue("작성 중");
    await students.nth(1).click();
    const prompt = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
    await prompt.getByRole("button", { name: "계속 작성" }).click();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("작성 중");
    await expect(field).toBeInViewport({ ratio: 0.95 });
    await page.screenshot({ path: info.outputPath(`${journal ? "journal" : "schedule"}-${width}.png`), animations: "disabled" });
    await students.nth(1).click();
    await prompt.getByRole("button", { name: "닫기" }).click();
    await expect(field).toHaveValue("");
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
  await prompt.getByRole("button", { name: "닫기" }).click();
  await expect(page).toHaveURL(/students/);
});
