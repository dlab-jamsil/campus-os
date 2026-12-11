import { showReaderPane } from "./support/lesson-reader-pane";
import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installDocumentLesson } from "./support/lesson-document-fixture";

for (const [width, height] of [[1280, 720], [1440, 900], [1024, 720], [390, 844]]) test(`${width}px 코드와 실행 버튼이 같은 화면에 보이고 긴 코드는 내부에서 스크롤한다`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  const mock = await installDocumentLesson(page);
  const code = mock.getLesson().units[0].contentBlocks.find((block: { id: string }) => block.id === "coding");
  code.code = Array.from({ length: 80 }, (_, index) => `console.log('연습 ${index + 1}');`).join("\n");
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  const pane = page.getByRole("complementary", { name: "문제 풀이", exact: true });
  await showReaderPane(page);
  await pane.getByRole("tab", { name: "코딩 도전", exact: true }).click();
  if (width < 901) await pane.evaluate(element => element.scrollIntoView({ block: "start" }));
  const runner = pane.getByRole("region", { name: "JavaScript 코드 실행기", exact: true });
  const editor = runner.locator(".cm-editor");
  const run = runner.getByRole("button", { name: "실행", exact: true });
  if (process.env.CAPTURE_LESSON_FEEDBACK) await page.screenshot({ path: `.impeccable/review/lesson-code-${width}.png` });
  const bounds = await pane.boundingBox();
  const codeBounds = await editor.boundingBox();
  const runBounds = await run.boundingBox();
  expect(runBounds!.y).toBeGreaterThanOrEqual(bounds!.y);
  const saveBar = page.getByTestId("lesson-book-header");
  const saveBounds = await saveBar.boundingBox();
  expect(runBounds!.y).toBeGreaterThan(saveBounds!.y + saveBounds!.height);
  expect(runBounds!.y + runBounds!.height).toBeLessThanOrEqual(height);
  expect(codeBounds!.height).toBeGreaterThanOrEqual(200);
  expect(codeBounds!.y + codeBounds!.height).toBeLessThanOrEqual(height);
  if (width >= 901) {
    expect(await pane.evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
    if (height === 900) expect(codeBounds!.height).toBeGreaterThan(300);
  }
  const left = page.locator("section[aria-label='교안 설명']");
  const leftScroll = await left.evaluate(element => element.scrollTop);
  await editor.hover(); await page.mouse.wheel(0, 800);
  await expect.poll(() => runner.locator(".cm-scroller").evaluate(element => element.scrollTop)).toBeGreaterThan(100);
  expect((await run.boundingBox())!.y).toBeCloseTo(runBounds!.y, 0);
  expect(await left.evaluate(element => element.scrollTop)).toBe(leftScroll);
  await run.click();
  await expect(runner.getByRole("region", { name: "터미널", exact: true })).toContainText("실행을 마쳤습니다.");
  await runner.getByText("표준 입력이 필요해요", { exact: true }).click();
  await runner.getByLabel("JavaScript 표준 입력", { exact: true }).fill("5");
  expect((await run.boundingBox())!.y).toBeCloseTo(runBounds!.y, 0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

for (const user of ["관리자", "샘플학생01"] as const) test(`${user} Python 코드의 실행과 채점 도구도 편집기를 가리지 않는다`, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/lessons?lesson=201"); await loginAs(page, user);
  const runner = page.getByRole("region", { name: "Python 코드 실행기", exact: true }).first();
  await expect(runner.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
  if (process.env.CAPTURE_LESSON_FEEDBACK) await page.screenshot({ path: `.impeccable/review/lesson-python-${user === "관리자" ? "admin" : "student"}.png` });
  const bounds = await runner.boundingBox();
  const code = await runner.locator(".cm-editor").boundingBox();
  const output = await runner.getByRole("region", { name: "실행 입력과 결과", exact: true }).boundingBox();
  expect(code!.height).toBeGreaterThanOrEqual(140);
  expect(output!.y + output!.height).toBeLessThanOrEqual(bounds!.y + bounds!.height + 1);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(720);
});
