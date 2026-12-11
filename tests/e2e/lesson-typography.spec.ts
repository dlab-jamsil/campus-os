import { openExerciseSettings, openPaper } from "./support/lesson-authoring";
import { showReaderPane } from "./support/lesson-reader-pane";
import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";

const lessonUrl = "/lessons?collection=601&chapter=201&page=401";
const paragraph = "변수(variable)는 **값에 붙인 이름**입니다. [color=blue]중요한 내용[/color]을 구분하고 *한글 설명과 English 용어*를 함께 읽습니다. `print(name)`으로 결과를 확인하세요.";
const code = '# 한글 주석과 Python 코드\nname = "예시"\nprint(name)\n';

async function openTypographyLesson(page: Page) {
  const lesson = JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
  const unit = { ...lesson.units[0], contentBlocks: [
    { id: "heading", type: "heading", level: 2, text: "변수와 문자열 함께 읽기" },
    { id: "intro", type: "paragraph", text: paragraph },
    { id: "sample", type: "code", purpose: "example", language: "python", code },
    { id: "result", type: "output", text: "예시\nHello, Python!" },
    { id: "long", type: "code", purpose: "example", language: "text", code: "긴 코드는 내부에서 스크롤합니다: " + "variable_".repeat(40) },
    { id: "example", type: "code", purpose: "practice", language: "python", code },
  ] };
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [{ ...lesson, units: [unit] }], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  await page.goto(lessonUrl); await loginAs(page, "샘플학생01");
  await expect(page.getByRole("region", { name: "교안 설명", exact: true }).getByText("값에 붙인 이름", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "교안 설명", exact: true }).locator("pre code span").first()).toBeVisible();

  await page.evaluate(() => document.fonts.ready);
}

// Confirm the font actually drawing glyphs, not just a declared CSS fallback stack.
async function expectRenderedWebFont(page: Page, locator: Locator, family: RegExp) {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("DOM.enable");
    await session.send("CSS.enable");
    await expect.poll(async () => {
      // CodeMirror can replace a line during measurement. Probe the currently rendered line.
      await locator.evaluate(element => element.setAttribute("data-font-probe", "active"));
      const { root } = await session.send("DOM.getDocument");
      const { nodeId } = await session.send("DOM.querySelector", {
        nodeId: root.nodeId, selector: '[data-font-probe="active"]',
      });
      if (!nodeId) return [];
      try {
        const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
        return fonts.filter(font => font.isCustomFont && font.glyphCount > 0).map(font => font.familyName);
      } catch (error) {
        if (error instanceof Error && error.message.includes("Could not find node with given id")) return [];
        throw error;
      }
    }).toContainEqual(expect.stringMatching(family));
  } finally {
    await session.detach();
    await locator.evaluate(element => element.removeAttribute("data-font-probe"));
  }
}

for (const width of [1280, 768, 390]) test(`${width}px 교안의 한글·강조·코드에 실제 웹폰트를 적용한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  const fonts: string[] = [];
  page.on("request", request => { if (request.resourceType() === "font") fonts.push(request.url()); });
  await openTypographyLesson(page);
  const reader = page.getByRole("region", { name: "교안 설명", exact: true });
  const body = reader.locator("p").first();
  await expect(body).toHaveCSS("font-size", "16px");
  await expect(body).toHaveCSS("line-height", "28.8px");
  await expectRenderedWebFont(page, body, /Pretendard/i);
  await expectRenderedWebFont(page, body.locator("strong"), /Pretendard/i);
  await expectRenderedWebFont(page, body.locator("em"), /Pretendard/i);
  await expectRenderedWebFont(page, body.locator("code"), /D2Coding/i);
  await expectRenderedWebFont(page, reader.locator("pre code").first(), /D2Coding/i);
  await expectRenderedWebFont(page, reader.getByText("예시\nHello, Python!", { exact: true }), /D2Coding/i);
  await showReaderPane(page);
  await expectRenderedWebFont(page, page.locator(".cm-line").first(), /D2Coding/i);
  expect(fonts.every(url => new URL(url).origin === new URL(page.url()).origin)).toBe(true);
  const subsets = fonts.filter(url => url.includes("PretendardVariable.subset"));
  expect(subsets.length).toBeGreaterThan(0); expect(subsets.length).toBeLessThan(92);
  await showReaderPane(page, "교안");
  const longCode = reader.getByLabel("Text 코드 예시", { exact: true });
  expect(await longCode.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `.impeccable/review/lesson-type-${width}.png`, animations: "disabled" });
  if (width === 390) {
    await showReaderPane(page);
    await page.locator(".cm-editor").scrollIntoViewIfNeeded();
    await page.screenshot({ path: ".impeccable/review/lesson-type-practice-390.png", animations: "disabled" });
  }
  if (width === 1280) {
    // Equivalent CSS viewport for 200% desktop zoom; browser-chrome zoom is not automated here.
    await page.setViewportSize({ width: 640, height: 360 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(body).toBeVisible();
    await page.screenshot({ path: ".impeccable/review/lesson-type-reflow.png", animations: "disabled" });
  }
});

test("일반 편집과 Markdown·코드 입력에서 본문과 고정폭 글꼴을 구분한다", async ({ page }) => {
  await page.goto(lessonUrl); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  const body = page.getByRole("textbox", { name: "본문 내용", exact: true }).first();
  await body.fill(paragraph);
  await expect(body).toHaveCSS("font-family", /Campus Lesson Sans/);
  await page.getByRole("combobox", { name: "추가할 블록", exact: true }).selectOption("code");
  await expect(page.getByRole("textbox", { name: "예제 코드", exact: true }).first()).toHaveCSS("font-family", /Campus Lesson Mono/);
  await expect(page.getByRole("textbox", { name: "실행 결과", exact: true }).first()).toHaveCSS("font-family", /Campus Lesson Mono/);
  await page.evaluate(() => document.fonts.ready);
  await expectRenderedWebFont(page, page.getByRole("region", { name: "본문 내용 서식 미리보기" }).first(), /Pretendard/i);
  await body.scrollIntoViewIfNeeded();
  await page.screenshot({ path: ".impeccable/review/lesson-type-editor.png", animations: "disabled" });
  await page.getByRole("tab", { name: "Markdown 편집", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "교안 Markdown", exact: true })).toHaveCSS("font-family", /Campus Lesson Mono/);

  await openExerciseSettings(page);
  const startCode = page.getByRole("textbox", { name: "시작 코드", exact: true }).first();
  await expect(startCode).toHaveCSS("font-family", /Campus Lesson Mono/);
  await startCode.fill('print("글꼴을 적용해도 편집됩니다.")');
  await expect(startCode).toHaveText('print("글꼴을 적용해도 편집됩니다.")');
});

test("웹폰트를 불러오지 못해도 모바일에서 교안 읽기와 편집을 이어간다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/fonts/**", route => route.abort());
  await page.goto(lessonUrl); await loginAs(page, "관리자");
  await expect(page.getByRole("region", { name: "교안 설명", exact: true }).locator("p").first()).toBeVisible();
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  const body = page.getByRole("textbox", { name: "본문 내용", exact: true }).first();
  await body.fill("글꼴 로딩에 실패해도 **교안 편집**을 계속합니다.");
  await expect(page.getByRole("region", { name: "본문 내용 서식 미리보기" }).locator("strong")).toHaveText("교안 편집");
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => [...document.fonts].filter(font => font.status === "error").length)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("교안 밖의 대시보드에서는 교안 웹폰트를 다운로드하지 않는다", async ({ page }) => {
  const fonts: string[] = [];
  page.on("request", request => { if (request.resourceType() === "font") fonts.push(request.url()); });
  await page.goto("/dashboard"); await loginAs(page, "관리자");
  await expect(page.locator("main")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(fonts).toEqual([]);
});
