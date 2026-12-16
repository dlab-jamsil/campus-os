import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

test("교안 수정 권한이 없는 강사는 메뉴에서 교안 본문과 목차를 읽고 아무것도 바꾸지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  // 강사 내 반 과정은 담당 반 과정(Python C1)에 연결된 교안만 보입니다(실제 BE MINE 조건).
  const mock = await installAuthMock(page, { capabilities: [], includeSecondLessonChapter: true, courseLessonLinks: [{ collectionId: 601, studentDefault: false }] });
  const writes: string[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/v1/lesson") && !["GET", "HEAD", "OPTIONS"].includes(request.method())) writes.push(`${request.method()} ${path}`);
  });
  await page.goto("/dashboard");
  await loginAs(page, "Young 강사");
  await page.getByRole("navigation", { name: "페이지 탐색" }).getByRole("link", { name: "교안/자료" }).click();
  await expect(page).toHaveURL(/\/lessons$/);
  for (const name of ["교안 만들기", "외부 교안 등록", "학습 현황"]) await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await expect(page.getByRole("button", { name: /챕터 추가|교안 관리|내보내기|가져오기/ })).toHaveCount(0);

  for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/lessons?collection=601&chapter=201&page=403");
    await expect(page.getByText("메서드는 객체가 수행하는 동작입니다.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /^(편집|챕터 편집|저장)$/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  expect(writes).toEqual([]);
  expect(mock.getLessonMutations()).toEqual([]);
  expect(mock.getLessonCollectionMutations()).toEqual([]);
});

test("읽기 전용 강사가 관리 전용 URL을 열면 강의 홈으로 돌아간다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: [] });
  await page.goto("/lessons");
  await loginAs(page, "Young 강사");
  for (const view of ["import", "export", "learning"]) {
    await page.goto(`/lessons?collection=601&view=${view}`);
    await expect(page).toHaveURL(/\/lessons\?collection=601$/);
    await expect(page.getByRole("button", { name: /가져오기|내보내기|챕터 추가/ })).toHaveCount(0);
  }
});

test("교안 수정 권한이 있는 강사는 기존처럼 교안을 만들고 관리한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: ["MATERIALS_EDIT"] });
  await page.goto("/lessons");
  await loginAs(page, "Young 강사");
  await expect(page.getByRole("button", { name: "교안 만들기", exact: true })).toBeVisible();
});

test("수정 권한이 없는 직원도 직접 URL로 교안을 읽을 수 있다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: [] });
  await page.goto("/lessons");
  await loginWithCredentials(page, "staff");
  await expect(page).toHaveURL(/\/lessons$/);
  await expect(page.getByRole("navigation", { name: "페이지 탐색" }).getByRole("link", { name: "교안/자료" })).toBeVisible();
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await expect(page.getByRole("button", { name: /챕터 추가|교안 관리|내보내기|가져오기/ })).toHaveCount(0);
});
