import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
  for (const [screen, url, role, label, minCount] of [
    ["schedule", "/schedule", "Young 강사", "토요일", 4],
    ["operations", "/operations", "관리자", "운영기록 유형 필터", 12],
    ["attendance", "/attendance", "관리자", "출결 날짜", 8],
    ["messages", "/messages", "관리자", "발송 내용 확인", 8],
    ["classroom", "/lessons?collection=601&view=classroom", "샘플학생01", "강의실 목차 검색", 3],
    ["library", "/lessons", "관리자", "교안 검색", 10],
    ["manage", "/lessons?collection=601&view=manage", "관리자", "교안", 8],
    ["exam", "/testing", "샘플학생01", "시험 종료", 4],
  ] as const) test(`${width}px ${screen} 조작 크기`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto(url);
    await loginAs(page, role);
    if (screen === "operations" && width <= 1000) {
      await expect(page.getByLabel(label)).toBeHidden();
      await expect(page.getByLabel("미확인만")).toBeVisible();
      await page.getByRole("button", { name: "기록 쓰기" }).click();
      await page.getByLabel("공유할 내용").fill("임시 기록");
      await page.getByRole("button", { name: "작성 접기" }).click();
      await page.getByRole("button", { name: "이어서 쓰기" }).click();
      await expect(page.getByLabel("공유할 내용")).toHaveValue("임시 기록");
      await page.getByRole("button", { name: /필터 열기/ }).click();
    }
    if (screen === "exam") {
      await page.getByRole("button", { name: /Python 기초 진단/ }).click();
      await page.getByRole("dialog").getByRole("button", { name: "응시 시작", exact: true }).click();
    }
    const target = page.getByLabel(label, { exact: true }).or(page.getByRole("button", { name: label, exact: true })).first();
    await expect(target).toBeVisible();
    if (screen === "library") {
      await expect(page.getByTestId("lesson-library-table").getByRole("button").first()).toBeVisible();
      await expect(page.getByRole("group", { name: "교안 상태" }).getByRole("button")).toHaveCount(4);
    }
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath(`${screen}-${width}.png`), animations: "disabled" });
    const minimum = width <= 900 ? 44 : 40;
    if (screen !== "schedule") expect((await target.boundingBox())!.height).toBe(screen === "exam" ? 44 : minimum);
    // 시간표의 탭은 묶음과 내부 버튼을 아래에서 각각 측정한다.
    const pressed = screen === "schedule" ? "" : ", button[aria-pressed]";
    const controls = page.locator(`:is(.icon-button, .ghost-button, .primary-button, .back-button, button[role=tab], select, input[type=date], input[type=search], [data-testid=lesson-library-table] button, [data-testid=lesson-library-attention] button${pressed}):visible`);
    expect(await controls.count()).toBeGreaterThanOrEqual(minCount);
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
      if (width === 390) await page.getByRole("button", { name: "학기·보기 설정" }).click();
      const semester = (await page.getByLabel("조회할 시간표 선택").boundingBox())!;
      for (const name of ["강사 시간표 범위", "시간표 화면 방식", "시간표 보기", "시간표 열 기준"]) {
        const group = page.getByLabel(name, { exact: true });
        const box = (await group.boundingBox())!;
        const isTabList = name === "시간표 화면 방식";
        expect(box.height).toBe(isTabList ? minimum : width <= 900 ? 52 : 40);
        if (width === 1280 && (name === "강사 시간표 범위" || name === "시간표 화면 방식")) {
          expect(box.y).toBe(semester.y);
          expect(box.height).toBe(semester.height);
        }
        const buttons = group.getByRole(isTabList ? "tab" : "button");
        expect(await buttons.count()).toBeGreaterThanOrEqual(2);
        for (const button of await buttons.all()) expect((await button.boundingBox())!.height).toBe(isTabList ? minimum : width <= 900 ? 44 : 32);
      }
      if (width === 390) await page.getByRole("button", { name: "전체 표 보기" }).click();
      if (width === 390) await expect(page.getByRole("dialog")).toBeHidden();
      const time = page.getByText("10:00 ~ 12:00", { exact: true });
      await expect(time).toBeVisible();
      await page.screenshot({ path: info.outputPath(`saturday-${width}.png`), animations: "disabled" });
      const slot = (await time.boundingBox())!;
      const card = (await page.getByRole("button", { name: /토요 파이썬/ }).first().boundingBox())!;
      expect(slot.x + slot.width).toBeLessThanOrEqual(card.x);
      expect(await time.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);

      // 운영체제별 대체 글꼴보다 넓은 경우에도 시간 열이 문구에 맞춰 늘어나야 한다.
      const wide = await time.evaluate(node => {
        node.style.fontFamily = "monospace";
        node.style.letterSpacing = "2px";
        const range = document.createRange();
        range.selectNodeContents(node);
        const text = range.getBoundingClientRect();
        const cell = node.getBoundingClientRect();
        return { left: text.left - cell.left, right: cell.right - text.right, overflow: node.scrollWidth - node.clientWidth };
      });
      expect(wide.overflow).toBe(0);
      expect(wide.left).toBeGreaterThanOrEqual(0);
      expect(wide.right).toBeGreaterThanOrEqual(0);
    }
  });
}

test.describe("넓은 터치 화면", () => {
  test.use({ hasTouch: true, viewport: { width: 1280, height: 720 } });

  test("넓은 터치 화면에서도 시간표 탭의 높이는 44px이다", async ({ page }) => {
    await page.goto("/schedule");
    await loginAs(page, "Young 강사");
    for (const name of ["내 시간표", "요일 시간표", "토요일", "강사별"]) {
      const button = page.getByRole(name === "요일 시간표" ? "tab" : "button", { name, exact: true });
      await expect(button).toBeVisible();
      expect((await button.boundingBox())!.height).toBe(44);
    }
  });

  test("교안 관리 버튼의 터치 영역은 44px 이상이다", async ({ page }) => {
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
