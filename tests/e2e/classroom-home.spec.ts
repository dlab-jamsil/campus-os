import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installCurriculumBoardMock } from "./support/curriculum-board-fixture";

for (const width of [390, 768, 1280]) test(`${width}px 강의 홈에서 목차와 실습을 찾고 원래 페이지로 이동한다`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
  await page.goto("/lessons?collection=601&view=classroom");
  await loginAs(page, "샘플학생01");
  await expect(page.getByRole("heading", { name: "파이썬 기초 학습 순서", exact: true })).toBeVisible();
  await page.getByRole("searchbox", { name: "강의실 목차 검색" }).fill("생성자");
  await page.getByRole("button", { name: /생성자와 self/ }).click();
  await expect(page).toHaveURL(/chapter=201&page=402/);
  const rail = page.getByRole("navigation", { name: "강의실 탐색" });
  const header = page.getByTestId("lesson-book-header");
  await expect(header.getByRole("button", { name: "교안 목록" })).toBeInViewport();
  await expect(header.getByRole("button", { name: "교안 목록" })).toHaveText("교안 목록");
  const pane = page.getByRole("group", { name: "학습 영역" });
  if (width <= 900) {
    await expect(pane.getByRole("button", { name: "교안" })).toHaveAttribute("aria-pressed", "true");
    const more = rail.getByRole("button", { name: "더보기" });
    await more.press("Enter");
    await page.keyboard.press("Tab");
    const projects = rail.getByRole("button", { name: "프로젝트" });
    await expect(projects).toBeFocused();
    await expect(rail.getByText("전체 화면", { exact: true })).toBeVisible();
    await expect(projects).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: testInfo.outputPath(`more-${width}.png`) });
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    await more.click();
    await projects.click();
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(more).toHaveAccessibleName("더보기 · 프로젝트");
    await expect(more).toBeInViewport({ ratio: 1 });
    expect(await rail.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  }
  await rail.getByRole("button", { name: "실습 찾기" }).click();
  await expect(page.getByRole("heading", { name: "실습 찾기" })).toBeVisible();
  await page.getByRole("searchbox", { name: "실습 검색" }).fill("없는 실습 이름");
  await expect(page.getByRole("status").filter({ hasText: "검색 결과가 없습니다." })).toBeVisible();
  await page.getByRole("searchbox", { name: "실습 검색" }).clear();
  await page.getByRole("button", { name: /생성자와 self/ }).click();
  await expect(page.getByLabel("실행할 Python 코드")).toBeFocused();
  if (width <= 900) {
    await expect(pane.getByRole("button", { name: "실습" })).toHaveAttribute("aria-pressed", "true");
    expect((await header.boundingBox())!.y + (await header.boundingBox())!.height).toBeLessThanOrEqual(104);
    for (const row of [rail, header]) {
      const buttons = await row.locator("button:visible").evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect()));
      for (const box of buttons) {
        expect(box.top).toBe(buttons[0].top);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.right).toBeLessThanOrEqual(width);
      }
    }
  }
  await expect(rail.locator("[aria-current=page]")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "실습 완료" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath(`practice-${width}.png`) });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test.describe("모바일 실습", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("터치 화면에서는 편집기에 초점을 주지 않고 실습을 보여 준다", async ({ page }) => {
    await page.goto("/lessons?collection=601&view=activities");
    await loginAs(page, "샘플학생01");
    await page.getByRole("button", { name: /생성자와 self/ }).click();
    const editor = page.getByLabel("실행할 Python 코드");
    await expect(editor).toBeInViewport();
    await expect(editor).not.toBeFocused();
  });
});

for (const width of [1280, 390]) test(`${width}px 교안 목록과 옛 관리 주소는 검색·펼침을 유지하는 하나의 목차를 사용한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  const url = /\/lessons\?collection=601$/;
  const contents = page.getByRole("region", { name: "챕터 목차" });
  const settings = page.getByRole("button", { name: "교안 설정", exact: true });
  const contentsTab = page.getByRole("button", { name: "목차", exact: true });
  const chapter = contents.getByRole("button", { name: "객체지향: class와 object 페이지 목차", exact: true });
  const search = contents.getByRole("searchbox");
  const list = await contents.locator("ol").first().elementHandle();
  await chapter.click();
  await settings.click();
  await contentsTab.click();
  await expect(page).toHaveURL(/collection=601&tab=contents$/);
  await expect(chapter).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("navigation", { name: "교안 화면" })).toBeVisible();
  await expect(contents.getByRole("checkbox", { name: "객체지향: class와 object 선택" })).toBeVisible();
  await search.fill("없는 목차");
  await expect(contents.getByRole("status")).toHaveText("검색 결과가 없습니다.");
  await search.fill("생성자");
  await settings.click();
  await contentsTab.click();
  await expect(search).toHaveValue("생성자");
  expect(await list!.evaluate(element => element.isConnected)).toBe(true);
  await expect(chapter).toHaveAttribute("aria-expanded", "true");
  await chapter.click();
  await expect(chapter).toHaveAttribute("aria-expanded", "false");
  await chapter.press("Enter");
  await expect(chapter).toHaveAttribute("aria-expanded", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await contents.getByRole("button", { name: /생성자와 self/ }).click();
  await expect(page).toHaveURL(/chapter=201&page=402/);
  await page.getByRole("button", { name: "강의 목차로 돌아가기" }).click();
  await expect(page).toHaveURL(url);
  await page.getByRole("navigation", { name: "이동 경로" }).getByRole("button", { name: "교안", exact: true }).click();
  await expect(page.getByTestId("lesson-library")).toBeVisible();
  await page.goto("/lessons?collection=601&view=manage");
  await expect(contentsTab).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(url);
  await expect(contents).toHaveCount(1);
  await page.goBack();
  await expect(page.getByTestId("lesson-library")).toBeVisible();
});

test("학생이 오래된 자료 주소를 열어도 교안 목록과 주 메뉴로 돌아갈 수 있다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const progressRequests: string[] = [];
  page.on("request", request => {
    if (/\/lessons\/[^/]+\/progress(?:\?|$)/.test(request.url())) progressRequests.push(request.url());
  });
  await page.goto("/lessons?external=98765432");
  await loginAs(page, "샘플학생01");
  for (const link of ["external", "lesson", "chapter", "collection"]) {
    await page.goto(`/lessons?${link}=98765432`);
    await expect(page.getByText("이 교안을 열 수 없습니다.")).toBeVisible();
    expect(progressRequests).toEqual([]);
    await expect(page.getByRole("button", { name: "교안 목록", exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "교안 목록", exact: true }).click();
  await expect(page).toHaveURL(/\/lessons$/);
  await expect(page.getByTestId("lesson-library")).toBeVisible();
});

for (const width of [1280, 390]) test(`${width}px 학생 홈은 게시된 커리큘럼에서 완료·지금·다음을 한 줄 노선으로 보여 준다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await installCurriculumBoardMock(page);
  await page.goto("/dashboard");
  await loginAs(page, "샘플학생01");
  const panel = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "내 커리큘럼" }) });
  const line = panel.getByRole("list", { name: "학습 위치" });
  await expect(line.getByRole("listitem")).toHaveText(["공통 입문완료", "Python AI Studio 1지금", "Python AI Studio 2다음", "Python AI Studio 3이후"]);
  await expect(line.locator("[aria-current=step]")).toHaveText("Python AI Studio 1지금");
  await expect(panel.getByText("다음 과정은 Python AI Studio 2입니다. 이후 갈래는 커리큘럼 전체 보기에서 확인할 수 있습니다.")).toBeVisible();
  const boxes = await line.getByRole("listitem").evaluateAll(items => items.map(item => item.getBoundingClientRect()).map(box => ({ top: Math.round(box.top), left: Math.round(box.left), right: Math.round(box.right) })));
  // 넓은 화면은 같은 높이의 한 줄, 좁은 화면은 위에서 아래로 겹치지 않게 쌓인다.
  if (width === 1280) { expect(new Set(boxes.map(box => box.top)).size).toBe(1); boxes.slice(1).forEach((box, index) => expect(box.left).toBeGreaterThanOrEqual(boxes[index].right - 1)); }
  else boxes.slice(1).forEach((box, index) => expect(box.top).toBeGreaterThan(boxes[index].top));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await panel.getByRole("button", { name: "커리큘럼 전체 보기" }).click();
  await expect(page).toHaveURL(/\/progress$/);
});

test("학생 홈 위치는 단계가 있는 과정을 단계별로 나누고 미배치·게시 전·조회 실패를 구분한다", async ({ page }) => {
  await installCurriculumBoardMock(page, { placement: { currentNodeId: "intro", currentStageIndex: 1, nextNodeId: null, completedNodeIds: [] } });
  await page.goto("/dashboard");
  await loginAs(page, "샘플학생01");
  const line = page.getByRole("list", { name: "학습 위치" });
  await expect(line.getByRole("listitem")).toHaveText(["공통 입문 기본과정완료", "공통 입문 중급과정지금", "공통 입문 심화과정이후"]);
  await expect(page.getByText("공통 입문", { exact: true })).toBeVisible();
  await expect(page.getByText("중급과정 단계")).toBeVisible();
  await expect(page.getByText("다음 과정은 선생님과 함께 정합니다. 이후 갈래는 커리큘럼 전체 보기에서 확인할 수 있습니다.")).toBeVisible();
});

test("학생 홈 위치는 미배치와 조회 실패를 성공처럼 보이지 않는다", async ({ page }) => {
  await installCurriculumBoardMock(page, { placement: { currentNodeId: null, nextNodeId: null, completedNodeIds: [] } });
  await page.goto("/dashboard");
  await loginAs(page, "샘플학생01");
  await expect(page.getByText("아직 커리큘럼 위치가 정해지지 않았습니다.", { exact: false })).toBeVisible();
  await expect(page.getByRole("list", { name: "학습 위치" })).toHaveCount(0);
});

test("학생 홈 위치 조회가 거부되면 오류와 다시 불러오기를 보여 준다", async ({ page }) => {
  await installCurriculumBoardMock(page, { failPlacement: true });
  await page.goto("/dashboard");
  await loginAs(page, "샘플학생01");
  await expect(page.getByRole("alert").filter({ hasText: "커리큘럼 위치를 불러오지 못했습니다." })).toBeVisible();
  await expect(page.getByRole("button", { name: "다시 불러오기" }).first()).toBeVisible();
});

test("커리큘럼이 게시 전이면 학생 홈은 미게시 안내를 보여 준다", async ({ page }) => {
  await installCurriculumBoardMock(page, { unpublished: true });
  await page.goto("/dashboard");
  await loginAs(page, "샘플학생01");
  await expect(page.getByRole("heading", { name: "내 커리큘럼" })).toBeVisible();
  await expect(page.getByText("아직 게시된 커리큘럼이 없습니다.")).toBeVisible();
  await expect(page.getByRole("list", { name: "학습 위치" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "커리큘럼 전체 보기" })).toHaveCount(0);
});
