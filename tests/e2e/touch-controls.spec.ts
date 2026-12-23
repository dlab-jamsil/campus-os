import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
  for (const [screen, url, role, label] of [
    ["schedule", "/schedule", "Young 강사", "토요일"],
    ["operations", "/operations", "관리자", "운영기록 유형 필터"],
    ["attendance", "/attendance", "관리자", "출결 날짜"],
    ["messages", "/messages", "관리자", "발송 내용 확인"],
    ["classroom", "/lessons?collection=601&view=classroom", "샘플학생01", "강의실 목차 검색"],
    ["manage", "/lessons?collection=601&view=manage", "관리자", "교안"],
    ["exam", "/testing", "샘플학생01", "시험 종료"],
  ] as const) test(`${width}px ${screen} 조작 크기`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto(url);
    await loginAs(page, role);
    if (screen === "exam") {
      await page.getByRole("button", { name: /Python 기초 진단/ }).click();
      await page.getByRole("dialog").getByRole("button", { name: "응시 시작", exact: true }).click();
    }
    const target = page.getByLabel(label, { exact: true }).or(page.getByRole("button", { name: label, exact: true })).first();
    await expect(target).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath(`${screen}-${width}.png`), animations: "disabled" });
    const minimum = width <= 900 ? 44 : 40;
    expect((await target.boundingBox())!.height).toBe(screen === "exam" ? 44 : minimum);
    const controls = page.locator(":is(.icon-button, .ghost-button, .primary-button, .back-button, button[aria-pressed], button[role=tab], select, input[type=date], input[type=search]):visible");
    const undersized = await controls.evaluateAll((items, size) => items.filter(item => {
      const { height, width } = item.getBoundingClientRect();
      return height < size || (item.matches(".icon-button") && width < size);
    }).map(item => item.outerHTML.slice(0, 140)), minimum);
    expect(undersized).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (screen === "exam" || screen === "manage") {
      for (const button of await page.getByRole("button", { name: label, exact: true }).all()) {
        await expect(button).toHaveCSS("white-space", "nowrap");
        expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(minimum);
      }
    }
    if (screen === "schedule") {
      if (width === 390) await page.getByRole("button", { name: "전체 표 보기" }).click();
      const time = page.getByText("10:00 ~ 12:00", { exact: true });
      await expect(time).toBeVisible();
      await page.screenshot({ path: info.outputPath(`saturday-${width}.png`), animations: "disabled" });
      const slot = (await time.boundingBox())!;
      const card = (await page.getByRole("button", { name: /토요 파이썬/ }).first().boundingBox())!;
      expect(slot.x + slot.width).toBeLessThanOrEqual(card.x);
      expect(await time.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    }
  });
}

test.describe("넓은 터치 화면", () => {
  test.use({ hasTouch: true, viewport: { width: 1280, height: 720 } });

  test("포인터가 거칠면 화면 너비와 관계없이 44px을 확보한다", async ({ page }) => {
    await page.goto("/lessons?collection=601&view=manage");
    await loginAs(page, "관리자");
    const back = page.getByRole("button", { name: "교안", exact: true });
    await expect(back).toHaveCSS("min-height", "44px");
    await expect(page.getByRole("button", { name: "챕터 추가" })).toHaveCSS("min-width", "44px");
    await expect(page.getByRole("group", { name: "챕터 상태" }).getByRole("button").first()).toHaveCSS("min-height", "44px");
    await back.focus();
    await back.press("Enter");
    await expect(page).toHaveURL(/\/lessons$/);
  });
});
