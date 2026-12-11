import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installDocumentLesson } from "./support/lesson-document-fixture";

// 편집기 툴바는 줄 폭을 넘는 도구를 ⋯ 메뉴로 접고, 보이는 도구는 잘리지 않습니다.
for (const width of [1440, 1280, 1024, 390]) test(`${width}px 편집기 툴바는 넘치는 도구를 접고 잘리는 도구가 없다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "교안 문서", exact: true })).toBeVisible();
  if (width >= 1050) await expect(page.getByRole("complementary", { name: "문제와 실습 편집" })).toBeVisible();

  for (const toolbar of [page.getByRole("toolbar", { name: "본문 삽입", exact: true }), page.getByRole("group", { name: "문서 서식", exact: true })]) {
    const box = (await toolbar.boundingBox())!;
    const size = await toolbar.evaluate((element) => ({ name: element.getAttribute("aria-label"), scroll: element.scrollWidth, client: element.clientWidth }));
    expect(size.scroll, JSON.stringify(size)).toBeLessThanOrEqual(size.client + 1);
    const controls = toolbar.locator(":scope > button, :scope > select, :scope > label, :scope > div");
    for (let index = 0; index < await controls.count(); index++) {
      const control = controls.nth(index);
      if (!(await control.isVisible())) continue;
      const item = (await control.boundingBox())!;
      expect(item.x).toBeGreaterThanOrEqual(box.x - 1);
      expect(item.x + item.width).toBeLessThanOrEqual(box.x + box.width + 1);
    }
  }

  // 실행 취소·다시 실행과 사진은 어떤 폭에서도 ⋯ 뒤로 접히지 않습니다.
  const format = page.getByRole("group", { name: "문서 서식", exact: true });
  for (const name of ["실행 취소", "다시 실행"]) await expect(format.getByRole("button", { name, exact: true })).toBeVisible();
  await expect(page.getByRole("toolbar", { name: "본문 삽입", exact: true }).getByRole("button", { name: "사진", exact: true })).toBeVisible();

  // 접힌 도구는 ⋯ 메뉴에서 그대로 쓸 수 있습니다.
  const insert = page.getByRole("toolbar", { name: "본문 삽입", exact: true });
  const more = insert.getByRole("button", { name: "삽입 도구 더 보기", exact: true });
  if (await more.count()) {
    await more.click();
    const menu = page.getByRole("menu", { name: "삽입 도구 더 보기 삽입 메뉴" });
    await expect(menu.getByRole("menuitem", { name: "빈 줄", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
  } else expect(width).toBe(1440);
});
