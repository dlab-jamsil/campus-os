import { installPageSaveClick } from "./support/lesson-authoring";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

for (const width of [1280, 390]) test(`${width}px 편집 목차는 현재 챕터 페이지만 보이고 전환기로 챕터를 옮긴다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  if (width < 1050) await page.getByRole("button", { name: "목차 열기", exact: true }).click();

  const switcher = page.getByRole("group", { name: "챕터 전환", exact: true });
  const select = switcher.getByRole("combobox", { name: "편집할 챕터", exact: true });
  const toc = page.getByRole("navigation", { name: "편집할 챕터와 페이지", exact: true });
  await expect(select).toHaveValue("201");
  await expect(switcher).toContainText("1/2장 · 4쪽");
  await expect(switcher.getByRole("button", { name: "이전 챕터 없음", exact: true })).toBeDisabled();
  // 다른 챕터 행은 목차에 섞이지 않고, 페이지마다 유형 표시가 붙습니다.
  await expect(toc.getByRole("button", { name: /^챕터 \d/ })).toHaveCount(0);
  await expect(toc.getByRole("button", { name: /반복문 프로젝트/ })).toHaveCount(0);
  await expect(toc.locator("small").filter({ hasText: /교재|실습|영상|정리|퀴즈/ }).first()).toBeVisible();
  const box = (await switcher.boundingBox())!;
  const first = (await toc.getByRole("button").first().boundingBox())!;
  expect(first.y).toBeGreaterThanOrEqual(box.y + box.height - 1);

  await switcher.getByRole("button", { name: "다음 챕터 02 반복문 프로젝트", exact: true }).click();
  await expect(page).toHaveURL(/chapter=202/);
  if (width < 1050 && !(await switcher.isVisible())) await page.getByRole("button", { name: "목차 열기", exact: true }).click();
  await expect(select).toHaveValue("202");
  await expect(switcher).toContainText("2/2장 · 1쪽");
  await expect(switcher.getByRole("button", { name: "다음 챕터 없음", exact: true })).toBeDisabled();
  await select.selectOption("201");
  await expect(page).toHaveURL(/chapter=201/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("자동 저장 중 다음 챕터를 누르면 저장을 마친 뒤 한 번에 이동한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { includeSecondLessonChapter: true });
  await installPageSaveClick(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  const next = page.getByRole("button", { name: "다음 챕터 02 반복문 프로젝트", exact: true });
  await expect(next).toBeEnabled();
  await next.evaluate(button => button.setAttribute("data-click-on-save", ""));
  await page.getByLabel("페이지 제목", { exact: true }).fill("이동 전에 저장한 페이지");
  await expect(page).toHaveURL(/chapter=202/);
  expect(mock.getLessonMutations()).toHaveLength(1);
  expect(mock.getLessonMutations()[0]).toMatchObject({ savedUnitId: 401, unit: { title: "이동 전에 저장한 페이지" } });
});
