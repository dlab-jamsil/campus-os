import { addLessonQuestion, openExerciseSettings, openPaper } from "./support/lesson-authoring";
import { showReaderPane } from "./support/lesson-reader-pane";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

for (const width of [1280, 768, 390]) test(`${width}px 선택칸 크기와 코드 예시·실습·문제 작성 흐름을 구분한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  const body = page.getByRole("region", { name: "교안 본문 편집", exact: true });
  await body.getByLabel("추가할 블록").selectOption("list");
  const list = body.locator('article[data-type="list"]').last();
  await list.getByRole("textbox", { name: "목록 내용", exact: true }).fill("어떤 값을 입력받는가?\n그 값을 어떤 규칙으로 처리하는가?\n어떤 결과를 출력하는가?");
  const select = await list.getByLabel("목록 모양").boundingBox(); const text = await list.getByRole("textbox", { name: "목록 내용", exact: true }).boundingBox();
  expect(select!.height).toBeGreaterThanOrEqual(40); expect(select!.height).toBeLessThanOrEqual(46);
  if (width > 640) expect(Math.abs(select!.y - text!.y)).toBeLessThanOrEqual(1);
  await list.scrollIntoViewIfNeeded(); await page.screenshot({ animations: "disabled", path: `.impeccable/review/editor-select-${width}.png` });
  await body.getByRole("button", { name: "2번 블록 뒤에 추가", exact: true }).click();
  await body.getByRole("group", { name: "2번째 위치에 추가할 블록" }).getByRole("button", { name: "코드 예시", exact: true }).click();
  const example = body.locator('article[data-type="code"]').first();
  await example.getByLabel("예제 코드").fill("print('본문 예시')");
  await expect(example).toContainText("읽기 전용");

  await addLessonQuestion(page, "code");
  const practice = page.getByRole("complementary", { name: "문제와 실습 편집" });
  await practice.getByLabel("시작 코드").fill("print('실습 전용')");
  await practice.scrollIntoViewIfNeeded(); await page.screenshot({ animations: "disabled", path: `.impeccable/review/editor-practice-${width}.png` });

  await addLessonQuestion(page);
  await expect(page.getByLabel("문제 내용", { exact: true })).toBeVisible();
  await page.getByLabel("문제 내용", { exact: true }).fill("출력 함수는?");
  await page.getByRole("radio",{name:"1번을 정답으로"}).check();
  const answerBox = await page.getByRole("radio",{name:"1번을 정답으로"}).locator("..").boundingBox();
  expect(answerBox!.height).toBeGreaterThanOrEqual(40);
  await page.getByRole("group", { name:"보기 · 정답에 표시하세요" }).scrollIntoViewIfNeeded();
  await page.screenshot({ animations: "disabled", path: `.impeccable/review/editor-question-${width}.png` });
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toBeVisible();
  const unit = (mock.getLessonMutations().at(-1)!.units as { contentBlocks: { id: string; purpose?: string; code?: string }[]; gradingRules: { blockId: string }[]; answerRules: unknown[] }[])[0];
  expect(unit.contentBlocks.filter(block => block.purpose)).toEqual(expect.arrayContaining([expect.objectContaining({ purpose: "example", code: "print('본문 예시')" }), expect.objectContaining({ purpose: "practice", code: "print('실습 전용')" })]));
  expect(unit.gradingRules[0].blockId).toBe("code-1"); expect(unit.answerRules).toHaveLength(1);
  await page.reload();
  const reader = page.getByRole("region", { name: "교안 설명", exact: true });
  await expect(reader).toContainText("print('본문 예시')"); await expect(reader).not.toContainText("print('실습 전용')");
  await showReaderPane(page);
  await expect(page.getByRole("tablist", { name: "문제 선택" }).getByRole("tab", { name: /^코딩 / })).toHaveCount(3);
  await page.getByRole("tab", { name: "코딩 3", exact: true }).click();
  await expect(page.getByRole("complementary", { name: "문제 풀이", exact: true })).toContainText("print('실습 전용')");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test("실습을 본문 예시로 바꾸는 확인을 취소하면 채점과 코드를 보존한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();

  await openExerciseSettings(page);
  const first = page.getByRole("complementary", { name: "문제와 실습 편집" });
  await first.getByRole("button", { name: "본문 코드 예시로 옮기기", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "취소", exact: true }).click();
  await expect(first.getByLabel("시작 코드")).toHaveText("class Student:\n    pass");
  await first.getByRole("button", { name: "본문 코드 예시로 옮기기", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "본문으로 옮기기", exact: true }).click();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toBeVisible();
  const unit = (mock.getLessonMutations().at(-1)!.units as { contentBlocks: unknown[]; gradingRules: unknown }[])[0];
  expect(unit.contentBlocks).toContainEqual({ id: "code-1", type: "code", language: "python", code: "class Student:\n    pass", purpose: "example" });
  expect(unit.gradingRules).toBeNull();
});
