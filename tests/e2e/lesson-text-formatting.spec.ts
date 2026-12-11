import { openPaper } from "./support/lesson-authoring";
import type { Locator } from "@playwright/test";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

async function selectText(input: Locator, text: string) {
  await input.focus();
  await input.evaluate((element: HTMLInputElement | HTMLTextAreaElement, text) => {
    const start = element.value.indexOf(text);
    if (start < 0) throw new Error(`선택할 텍스트가 없습니다: ${text}`);
    element.setSelectionRange(start, start + text.length);
  }, text);
}

for (const width of [1280, 768, 390]) test(`${width}px 교안 서식을 적용하고 Markdown 전환·저장·재조회한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  const body = page.getByRole("region", { name: "교안 본문 편집", exact: true });
  const input = body.getByRole("textbox", { name: "본문 내용", exact: true }).first();
  const block = body.locator('article[data-type="paragraph"]').first();
  const toolbar = block.getByRole("group", { name: "본문 내용 서식", exact: true });
  const original = "변수는 값에 붙인 이름입니다. 중요한 내용을 여러 가지 서식으로 강조하고 긴 한국어 문장도 편안하게 읽습니다.";
  await input.fill(original);
  await selectText(input, "값에 붙인 이름");
  await input.press("Tab");
  await expect(toolbar.getByRole("button", { name: "굵게", exact: true })).toBeFocused();
  // 단축키가 붙은 툴팁은 접근성 이름과 다르므로 설명으로만 연결한다.
  const boldTip = page.getByRole("tooltip", { name: "굵게 (Ctrl/Cmd+B)" });
  await expect(boldTip).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "굵게", exact: true })).toHaveAccessibleDescription("굵게 (Ctrl/Cmd+B)");
  await page.keyboard.press("Enter");
  await expect(input).toBeFocused();
  await expect(block.getByRole("region", { name: "본문 내용 서식 미리보기" }).locator("strong")).toHaveText("값에 붙인 이름");
  await toolbar.getByRole("button", { name: "굵게", exact: true }).click();
  await expect(input).toHaveValue(original);
  await input.press("ControlOrMeta+b");
  await input.press("ControlOrMeta+z");
  await expect(input).toHaveValue(original);
  await input.press("ControlOrMeta+Shift+z");
  await expect(input).toHaveValue(original.replace("값에 붙인 이름", "**값에 붙인 이름**"));
  await toolbar.getByLabel("본문 내용 글자 색상").selectOption("red");
  await expect(input).toHaveValue(original.replace("값에 붙인 이름", "**[color=red]값에 붙인 이름[/color]**"));
  await toolbar.getByLabel("본문 내용 글자 색상").selectOption("blue");
  await toolbar.getByLabel("본문 내용 글자 색상").selectOption("default");
  await expect(input).toHaveValue(original.replace("값에 붙인 이름", "**값에 붙인 이름**"));
  await toolbar.getByLabel("본문 내용 글자 색상").selectOption("blue");
  await input.press("ControlOrMeta+i");
  await selectText(input, "중요한 내용");
  await toolbar.getByRole("button", { name: "취소선", exact: true }).click();
  await expect(block.locator("s")).toHaveText("중요한 내용");
  await toolbar.getByRole("button", { name: "서식 지우기", exact: true }).click();
  await expect(block.locator("s")).toHaveCount(0);
  await block.scrollIntoViewIfNeeded();
  for (const control of await toolbar.locator("button, select").all()) {
    const box = await control.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(40); expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  }
  await page.screenshot({ path: `.impeccable/review/text-formatting-${width}.png`, animations: "disabled" });
  await page.getByRole("tab", { name: "Markdown 편집", exact: true }).click();
  const markdown = page.getByRole("textbox", { name: "교안 Markdown", exact: true });
  await expect(markdown).toHaveValue(/\*\*\[color=blue\]\*값에 붙인 이름\*\[\/color\]\*\*/);
  // Trigger the Markdown-to-block conversion, then return to regular editing.
  await markdown.fill((await markdown.inputValue()) + "\n\n**추가 설명**");
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await expect(input).toHaveValue(/\[color=blue\]/);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect.poll(() => JSON.stringify(mock.getLessonMutations().at(-1))).toContain("[color=blue]");
  await page.reload();
  await expect(page.getByText("값에 붙인 이름", { exact: true })).toBeVisible();
  const formatted = page.locator("strong span em").filter({ hasText: "값에 붙인 이름" });
  await expect(formatted).toHaveCount(1);
  await expect(formatted).toHaveCSS("color", "rgb(27, 92, 168)");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test("HTML과 지원하지 않는 색상을 실행하지 않고 코드 원문을 보존한다", async ({ page }) => {
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  const body = page.getByRole("region", { name: "교안 본문 편집", exact: true });
  const input = body.getByRole("textbox", { name: "본문 내용", exact: true }).first();
  const value = '<img src=x onerror="window.injected=true"> [color=url(javascript:alert(1))]안전[/color] `**코드**`';
  await input.fill(value);
  await page.getByRole("button", { name: "보기 화면", exact: true }).click();
    const preview = page.getByRole("region", { name: "교안 설명", exact: true });
  await expect(preview).toContainText('<img src=x onerror="window.injected=true">');
  await expect(preview.locator("img")).toHaveCount(0);
  await expect(preview.locator("code").filter({ hasText: "**코드**" })).toBeVisible();
  expect(await page.evaluate(() => "injected" in window)).toBe(false);
});


test("겹친 서식을 모두 지우고 이미 색칠한 문장 일부의 색상을 바꾼다", async ({ page }) => {
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  const block = page.getByRole("region", { name: "교안 본문 편집", exact: true }).locator('article[data-type="paragraph"]').first();
  const input = block.getByRole("textbox", { name: "본문 내용", exact: true });
  const toolbar = block.getByRole("group", { name: "본문 내용 서식", exact: true });
  const preview = block.getByRole("region", { name: "본문 내용 서식 미리보기" });
  await input.fill("중요한 내용"); await selectText(input, "중요한 내용");
  await toolbar.getByRole("button", { name: "굵게", exact: true }).click();
  await toolbar.getByLabel("본문 내용 글자 색상").selectOption("blue");
  await toolbar.getByRole("button", { name: "기울임", exact: true }).click();
  await toolbar.getByRole("button", { name: "서식 지우기", exact: true }).click();
  await expect(input).toHaveValue("중요한 내용");
  await expect(preview.locator("strong, em")).toHaveCount(0);
  await input.fill("앞부분 가운데 뒷부분"); await selectText(input, "앞부분 가운데 뒷부분");
  await toolbar.getByLabel("본문 내용 글자 색상").selectOption("red");
  await selectText(input, "가운데");
  await toolbar.getByLabel("본문 내용 글자 색상").selectOption("blue");
  await expect(preview).toHaveText("앞부분 가운데 뒷부분");
  await expect(preview.getByText("가운데", { exact: true })).toHaveCSS("color", "rgb(27, 92, 168)");
  await expect(preview.getByText("앞부분", { exact: false }).last()).toHaveCSS("color", "rgb(173, 47, 38)");
});
