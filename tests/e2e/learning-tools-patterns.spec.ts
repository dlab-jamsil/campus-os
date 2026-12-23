import { expect, loginAs, test } from "./support/core-flow-fixture";
import type { Locator, Page } from "@playwright/test";

async function fits(page: Page, element: Locator) {
  const box = await element.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

for (const width of [1280, 768, 390]) {
  test(`${width}px 학습 도구 목록은 실제 과정과 상태로 필터링한다`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    await page.goto("/lessons"); await loginAs(page, "관리자");
    const library = page.getByTestId("lesson-library");
    const course = page.getByRole("combobox", { name: "과정 선택" });
    await expect(course).toBeVisible();
    await fits(page, library);
    await course.click();
    await course.fill("Python C1");
    await page.getByRole("option", { name: /Python C1/ }).click();
    await expect(library.getByText("조건에 맞는 교안이 없습니다.")).toBeVisible();
    await expect(course).toHaveValue("Python C1");
    await expect(page).toHaveURL(/course=71/);
    await page.reload();
    await expect(course).toHaveValue("Python C1");
    await expect(library.getByText("조건에 맞는 교안이 없습니다.")).toBeVisible();
    await library.getByRole("button", { name: "검색·필터 지우기" }).click();
    await expect(library.getByRole("button", { name: /파이썬 기초 학습 순서/ })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`lessons-${width}.png`), fullPage: true });

    await page.goto("/testing");
    const assessment = page.getByRole("button", { name: /Python 기초 진단/ });
    await expect(assessment).toBeVisible();
    await expect(assessment).toContainText(/문항 · \d+분/);
    await page.getByRole("combobox", { name: "과정", exact: true }).selectOption({ label: "Python C1" });
    await fits(page, assessment);
    await page.screenshot({ path: info.outputPath(`testing-${width}.png`), fullPage: true });
    await assessment.click();
    await page.getByRole("button", { name: "편집", exact: true }).click();
    await expect(page.getByRole("navigation", { name: "문항 목차" })).toBeVisible();
    await fits(page, page.getByRole("button", { name: "초안 저장", exact: true }));
    await page.screenshot({ path: info.outputPath(`testing-editor-${width}.png`), fullPage: true });

    await page.goto("/certifications");
    const table = page.getByRole("table", { name: "자격증 관리 목록" });
    await expect(table).toBeVisible();
    await page.getByRole("group", { name: "자격증 상태" }).getByRole("button", { name: /사용 중/ }).click();
    await expect(table.getByRole("row").filter({ hasText: "COS 3급" })).toBeVisible();
    await fits(page, table);
    const row = table.getByRole("row").filter({ hasText: "COS 3급" });
    await fits(page, row.getByRole("button", { name: "COS 3급 보관", exact: true }));
    expect((await row.locator(".status-badge").boundingBox())!.width).toBeLessThan(100);
    await expect(row).toContainText("Python C1");
    await expect(row).toContainText("3명");
    await page.screenshot({ path: info.outputPath(`certifications-${width}.png`), fullPage: true });

    await page.goto("/contests");
    const contests = page.getByRole("navigation", { name: "대회 선택" });
    await expect(contests).toBeVisible();
    await fits(page, contests);
    await fits(page, page.getByRole("link", { name: "공식 일정 확인" }));
    const registrations = page.getByRole("region", { name: /참가 학생/ });
    await expect(registrations.getByRole("listitem")).toHaveCount(3);
    await fits(page, registrations);
    await expect(page.getByRole("button", { name: "학생 신청·수상 등록", exact: true })).toHaveCSS("background-color", "rgb(20, 24, 31)");
    await page.screenshot({ path: info.outputPath(`contests-${width}.png`), fullPage: true });
  });

  test(`${width}px 타자 기록은 한글 조합을 포함하고 일괄 입력은 제외하며 다음 키가 화면 안에 보인다`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    await page.goto("/typing"); await loginAs(page, "샘플학생01");
    await expect(page.getByLabel("가상 키보드")).toBeVisible();
    const metrics = page.getByLabel("현재 타자 기록");
    await expect(metrics).toContainText("새로고침하면 초기화됩니다.");
    const general = page.getByLabel("문장을 입력하세요");
    const sentence = await page.getByLabel("연습 문장").innerText();
    await general.fill(sentence);
    await expect(metrics.getByRole("status")).toContainText("기록에 넣지 않았어요");
    await expect(metrics.locator("dd")).toHaveText(["—", "100%"]);
    await general.press("Enter");
    await expect(metrics.locator("dd")).toHaveCount(2);

    await page.getByRole("button", { name: "일반 타자" }).click();
    await general.focus();
    const session = await page.context().newCDPSession(page);
    for (const text of ["ㅊ", "천천히"]) {
      await session.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
    }
    await session.send("Input.insertText", { text: "천천히" });
    await general.pressSequentially(sentence.slice(3));
    await expect(metrics.locator("dd")).toHaveCount(4);
    await general.press("Enter");
    const saved = await metrics.locator("dd").allTextContents();
    expect(saved[2]).toMatch(/^[1-9]\d*타\/분$/);
    expect(saved[3]).toBe(saved[2]);

    await page.getByRole("button", { name: "코딩 타자" }).click();
    const input = page.getByLabel("코드를 그대로 입력하세요");
    await input.press("f");
    const keyboard = page.getByLabel("가상 키보드");
    const active = keyboard.locator('[data-active="true"]');
    await expect(active).toHaveText("O");
    await expect(active).toBeInViewport({ ratio: 1 });
    await expect(input).toBeFocused();
    await fits(page, active);
    await fits(page, keyboard);
    expect(await keyboard.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`typing-key-${width}.png`), fullPage: true });
    await input.pressSequentially("or");
    await expect(active).toHaveText("Space");
    await expect(active).toBeInViewport({ ratio: 1 });
    await input.fill("wrong");
    await expect(metrics.locator("div").filter({ has: page.locator("dt", { hasText: "정확도" }) }).last()).toContainText("0%");
    await expect(page.getByRole("button", { name: "다음 문장" })).toBeDisabled();
    await input.fill("for number in range(1, 6):\n    print(number)");
    await expect(page.getByRole("button", { name: "다음 문장" })).toBeEnabled();
    await fits(page, input);
    await expect(metrics.locator("dd")).toHaveText(["—", "100%", ...saved.slice(2)]);
    const cells = metrics.locator("dl > div");
    await expect(cells).toHaveCount(4);
    const bounds = await cells.evaluateAll((elements) => elements.map((element) => { const box = element.getBoundingClientRect(); return { x: box.x, y: box.y, right: box.right }; }));
    expect(bounds[0].y).toBe(bounds[1].y);
    expect(bounds[0].right).toBeLessThanOrEqual(bounds[1].x);
    await page.screenshot({ path: info.outputPath(`typing-${width}.png`), fullPage: true });
    await input.press("Enter");
    await expect(page.getByLabel("연습 문장")).toContainText("def greet");
    await expect(metrics.locator("dd")).toHaveText(saved);
    await page.reload();
    await expect(page.getByRole("button", { name: "일반 타자" })).toHaveAttribute("aria-pressed", "true");
    await expect(metrics.locator("dd")).toHaveText(["—", "—"]);
  });
}

test("태블릿 타자에서 조합 이벤트 없는 두 글자는 기록하고 두 글자 붙여넣기는 제외한다", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/typing");
  await loginAs(page, "샘플학생01");
  const input = page.getByLabel("문장을 입력하세요");
  const metrics = page.getByLabel("현재 타자 기록");
  const status = metrics.getByRole("status");
  const sentence = await page.getByLabel("연습 문장").innerText();

  await input.focus();
  await page.keyboard.insertText("천");
  await input.selectText();
  await page.keyboard.insertText("처너");
  await expect(input).toHaveValue("처너");
  await expect(status).toBeEmpty();
  await input.selectText();
  await page.keyboard.insertText(sentence.slice(0, 2));
  await input.pressSequentially(sentence.slice(2));
  await input.press("Enter");
  await expect(metrics.locator("dd")).toHaveCount(4);
  const saved = await metrics.locator("dd").allTextContents();

  await page.keyboard.insertText("오늘");
  await input.selectText();
  await input.press("ControlOrMeta+c");
  await input.press("Backspace");
  await input.press("ControlOrMeta+v");
  await expect(input).toHaveValue("오늘");
  await expect(status).toHaveText("한 번에 입력한 문장은 기록에 넣지 않았어요.");
  await expect(metrics.locator("dd")).toHaveText(["—", "100%", ...saved.slice(2)]);
});
