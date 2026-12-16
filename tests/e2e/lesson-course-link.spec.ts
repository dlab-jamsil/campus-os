import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";
import { installCourseLinksMock } from "./support/course-lesson-links-fixture";

for (const width of [1440, 1280, 768, 390]) test(`${width}px 다중 연결과 순서·공개를 저장한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
  await page.unroute("**/api/v1/**"); await installAuthMock(page); const mock = await installCourseLinksMock(page);
  await page.goto("/lessons?view=links&course=71"); await loginAs(page, "관리자");
  const manager = page.getByRole("region", { name: "교안 연결 관리", exact: true });
  await manager.getByRole("button", { name: "교안 추가", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "교안 연결 추가" });
  await expect(modal.getByRole("checkbox", { name: /파이썬 기초/ })).toBeDisabled();
  await modal.getByRole("searchbox").fill("반복문");
  await modal.getByRole("checkbox", { name: /반복문 연습/ }).check();
  await modal.getByRole("searchbox").fill("");
  await modal.getByRole("checkbox", { name: /게시 전 프로젝트/ }).check();
  await modal.getByRole("button", { name: "선택한 교안 추가" }).click();
  await expect(modal).toHaveCount(0);
  expect(mock.writes[0].body).toEqual({ version: 3, links: [{ collectionId: 601, studentDefault: true }, { collectionId: 602, studentDefault: false }, { collectionId: 603, studentDefault: false }] });
  const list = manager.getByRole("region", { name: "순서 있는 연결 목록" });
  const up = list.getByRole("button", { name: "반복문 연습 위로 이동" });
  await up.focus(); await page.keyboard.press("Enter");
  await expect(list.getByRole("listitem").first()).toContainText("반복문 연습");
  const detail = manager.getByRole("complementary", { name: "선택 연결 상세" });
  await list.getByRole("button", { name: /반복문 연습.*챕터/ }).click();
  await detail.getByRole("switch", { name: "선택 연결 과정 수강생 공개" }).click();
  await expect(detail.getByRole("switch", { name: "선택 연결 과정 수강생 공개" })).toBeChecked();
  // 행에는 스위치 대신 학생에게 보이는지와 공개 범위가 보입니다.
  await expect(list.getByRole("listitem").first()).toContainText("보임");
  await expect(list.getByRole("listitem").first()).toContainText("과정 수강생");
  await expect(list.getByRole("listitem").nth(1)).toContainText("과정 수강생");
  await expect(list.getByRole("listitem").nth(2)).toContainText("안 보임");
  await list.getByRole("button", { name: /게시 전 프로젝트.*챕터/ }).click();
  await expect(detail).toContainText("게시 전 교안은 공개 설정을 켜도 학생에게 보이지 않습니다.");
  await detail.getByRole("checkbox", { name: /토요 파이썬/ }).click();
  await expect(detail.getByRole("checkbox", { name: /토요 파이썬/ })).toBeChecked();
  expect(mock.writes.at(-1)?.body).toEqual({ version: 6, opened: true });
  await expect(detail.getByRole("listitem")).toHaveText(["반복문 연습", "파이썬 기초 학습 순서"]);
  await expect(list.getByRole("listitem").nth(2)).toContainText("토요 파이썬");
  await expect(manager).not.toContainText("46007");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  const panels = await Promise.all([manager.getByRole("combobox", { name: "과정 선택" }), list, detail].map(item => item.boundingBox()));
  for (const box of panels) { expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width); }
  if (width === 1440) expect(Math.abs(panels[1]!.y - panels[2]!.y)).toBeLessThan(2);
  await detail.getByRole("button", { name: "연결 해제", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "연결 해제", exact: true }).click();
  await expect(list.getByRole("listitem")).toHaveCount(2);
});

test("강사의 내 반 과정은 담당 반 과정에 연결된 교안만 보이고 연결 없는 교안은 과정 전체에서만 보인다", async ({ page }) => {
  await page.goto("/lessons"); await loginAs(page, "Young 강사");
  const filter = page.getByRole("combobox", { name: "과정 선택" });
  await expect(filter).toHaveValue("과정 전체");
  await filter.click();
  await page.getByRole("option", { name: /내 반 과정/ }).click();
  // 실제 BE MINE 조건과 같게, 어느 과정에도 연결되지 않은 교안은 내 반 과정에 섞이지 않습니다.
  await expect(page.getByText("내 반 과정에 연결된 교안이 없습니다.")).toBeVisible();
  await expect(page.getByRole("table", { name: "교안 목록", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "과정 전체 보기" }).click();
  const row = page.getByRole("table", { name: "교안 목록", exact: true }).locator("tbody tr").filter({ hasText: "파이썬 기초 학습 순서" });
  await expect(row).toContainText("연결 없음");
});

test("강사의 내 반 과정에는 담당 반 과정(Python C1)에 연결된 교안이 보인다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { courseLessonLinks: [{ collectionId: 601, studentDefault: false }] });
  await page.goto("/lessons"); await loginAs(page, "Young 강사");
  const filter = page.getByRole("combobox", { name: "과정 선택" });
  await expect(filter).toHaveValue("과정 전체");
  await filter.click();
  await page.getByRole("option", { name: /내 반 과정/ }).click();
  await expect(page.getByRole("combobox", { name: "과정 선택" })).toHaveValue("내 반 과정");
  const row = page.getByRole("table", { name: "교안 목록", exact: true }).locator("tbody tr").filter({ hasText: "파이썬 기초 학습 순서" });
  await expect(row).toContainText("Python C1");
  await expect(row).not.toContainText("연결 없음");
});

test("강사는 과정 연결은 읽기 전용이고 담당 반 공개만 바꾼다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { capabilities: ["MATERIALS_EDIT"] }); const mock = await installCourseLinksMock(page);
  await page.goto("/lessons?view=links&course=71"); await loginAs(page, "Young 강사");
  await expect(page.getByRole("button", { name: "교안 추가", exact: true })).toHaveCount(0);
  await expect(page.getByRole("switch", { name: "선택 연결 과정 수강생 공개" })).toBeDisabled();
  await expect(page.getByRole("button", { name: /위로 이동/ })).toBeDisabled();
  await page.getByRole("checkbox", { name: /토요 파이썬/ }).click();
  await expect(page.getByRole("checkbox", { name: /토요 파이썬/ })).toBeChecked();
  expect(mock.writes).toHaveLength(1); expect(mock.writes[0].path).toContain("/opening");
});

test("409 충돌은 최신 목록을 다시 조회하고 명시적으로 재시도한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page); const mock = await installCourseLinksMock(page, { conflict: true });
  await page.goto("/lessons?view=links&course=71"); await loginAs(page, "관리자");
  const control = page.getByRole("switch", { name: "선택 연결 과정 수강생 공개" });
  await control.click();
  await expect(page.getByRole("alert")).toContainText("다른 변경이 먼저 저장되었습니다");
  await expect(control).not.toBeChecked(); expect(mock.writes).toHaveLength(1);
  await control.click(); await expect(control).toBeChecked();
  expect(mock.writes[1].body.version).toBe(4);
});

test("연결 조회 실패는 다시 불러올 수 있다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page); const mock = await installCourseLinksMock(page, { failLoad: true });
  await page.goto("/lessons?view=links&course=71"); await loginAs(page, "관리자");
  await expect(page.getByRole("alert")).toBeVisible();
  mock.allowLoad();
  await page.getByRole("button", { name: "다시 불러오기", exact: true }).click();
  await expect(page.getByRole("switch", { name: "선택 연결 과정 수강생 공개" })).toBeEnabled();
});

test("학생 교안 목록은 서버 순서를 그대로 표시한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page); await installCourseLinksMock(page, { studentOrder: true });
  await page.goto("/lessons"); await loginAs(page, "샘플학생01");
  const cards = page.getByTestId("lesson-library").getByRole("button").filter({ has: page.locator("strong") });
  await expect(cards).toHaveText([/반복문 연습/, /파이썬 기초 학습 순서/]);
  await expect(page.getByRole("button", { name: /교안 만들기|교안 추가|외부 교안 등록|학습 현황|교안 연결 관리/ })).toHaveCount(0);
});


test("시간표 편집 권한 직원은 교안 내용 편집 없이 연결을 관리한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { capabilities: ["SCHEDULE_EDIT"] }); const mock = await installCourseLinksMock(page);
  await page.goto("/lessons?view=links&course=71"); await loginWithCredentials(page, "staff");
  await expect(page.getByRole("button", { name: "교안 추가", exact: true })).toBeEnabled();
  const control = page.getByRole("switch", { name: "선택 연결 과정 수강생 공개" });
  await control.click(); await expect(control).not.toBeChecked();
  expect(mock.writes[0].body).toEqual({ version: 3, links: [{ collectionId: 601, studentDefault: false }] });
  await page.getByRole("link", { name: "교안 목록 열기" }).click();
  await expect(page.getByRole("button", { name: "교안 만들기", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "외부 교안 등록", exact: true })).toHaveCount(0);
  await page.getByTestId("lesson-library").getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await expect(page.getByRole("heading", { name: "파이썬 기초 학습 순서", exact: true })).toBeVisible();
  // 관리 URL을 직접 열어도 materialsEdit 없는 직원에게 편집·삭제를 열지 않는다.
  await page.goto("/lessons?collection=601&view=manage");
  await expect(page).toHaveURL(/collection=601$/);
  for (const name of ["교안 관리", "교안 설정", "교안 삭제", "챕터 추가", "편집"]) {
    await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
  }
  for (const query of ["tab=settings", "tab=learning", "view=learning"]) {
    await page.goto(`/lessons?collection=601&${query}`);
    await expect(page.getByRole("heading", { name: "파이썬 기초 학습 순서", exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "교안 화면", exact: true })).toHaveCount(0);
    for (const name of ["교안 설정", "학습 현황", "챕터 추가", "편집"]) {
      await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
    }
    await expect(page.getByRole("checkbox")).toHaveCount(0);
  }
  await expect(page.getByRole("link", { name: "진단 테스트", exact: true })).toHaveCount(0);
  await page.goto("/testing");
  await expect(page).toHaveURL(/\/dashboard$/);
});

for (const width of [1440, 390]) test(`${width}px 공개 설정 모순을 과정 수강생 공개 끄기로 해소한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  await page.unroute("**/api/v1/**"); await installAuthMock(page); const mock = await installCourseLinksMock(page, { contradiction: true });
  await page.goto("/lessons?view=links&links=attention"); await loginAs(page, "관리자");
  const manager = page.getByRole("region", { name: "교안 연결 관리", exact: true });
  await expect(manager.getByRole("group", { name: "과정 연결 상태" }).getByRole("button", { name: /확인 필요/ })).toHaveAttribute("aria-pressed", "true");
  await expect(manager.getByRole("combobox", { name: "과정 선택" })).toHaveValue("Python C1");
  const warning = manager.getByRole("region", { name: "공개 설정 확인" });
  await expect(warning).toContainText("“게시 전 프로젝트” · 아직 학생에게 보이지 않습니다. 게시하면 이 과정의 수강생에게 공개됩니다.");
  const list = manager.getByRole("region", { name: "순서 있는 연결 목록" });
  await expect(list.getByRole("listitem").nth(1)).toContainText("과정 수강생 공개 켜짐");
  // 390에서도 경고와 연결 목록이 첫 화면 안에 들어옵니다.
  expect((await warning.boundingBox())!.y).toBeLessThan(width === 390 ? 844 : 900);
  expect((await list.getByRole("listitem").first().boundingBox())!.y).toBeLessThan(width === 390 ? 844 : 900);
  await warning.getByRole("button", { name: "과정 수강생 공개 끄기" }).click();
  await expect(warning).toHaveCount(0);
  expect(mock.writes.at(-1)?.body).toEqual({ version: 3, links: [{ collectionId: 601, studentDefault: true }, { collectionId: 603, studentDefault: false }] });
  await expect(list.getByRole("listitem").nth(1)).toContainText("공개 안 함");
  await expect(page.getByText("과정 수강생 공개를 껐습니다.")).toBeVisible();
  // 모순이 사라지면 확인 필요 과정도 없어집니다.
  await expect(manager.getByRole("group", { name: "과정 연결 상태" }).getByRole("button", { name: /확인 필요/ })).toContainText("0");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});

test("공개 설정 모순을 교안 게시로 해소한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page); const mock = await installCourseLinksMock(page, { contradiction: true });
  await page.goto("/lessons?view=links&course=71"); await loginAs(page, "관리자");
  const manager = page.getByRole("region", { name: "교안 연결 관리", exact: true });
  const warning = manager.getByRole("region", { name: "공개 설정 확인" });
  await warning.getByRole("button", { name: "교안 게시" }).click();
  await expect(warning).toHaveCount(0);
  expect(mock.publications).toEqual([{ collectionId: 603, body: { published: true, version: 2 } }]);
  expect(mock.writes).toHaveLength(0);
  const second = manager.getByRole("region", { name: "순서 있는 연결 목록" }).getByRole("listitem").nth(1);
  await expect(second).toContainText("1챕터 · 게시");
  await expect(second).toContainText("과정 수강생");
  await expect(second).not.toContainText("안 보임");
});

test("시간표 편집 권한만 있는 직원은 모순을 과정 수강생 공개 끄기로만 고친다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { capabilities: ["SCHEDULE_EDIT"] }); await installCourseLinksMock(page, { contradiction: true });
  await page.goto("/lessons?view=links&course=71"); await loginWithCredentials(page, "staff");
  const warning = page.getByRole("region", { name: "공개 설정 확인" });
  await expect(warning.getByRole("button", { name: "과정 수강생 공개 끄기" })).toBeEnabled();
  await expect(warning.getByRole("button", { name: "교안 게시" })).toHaveCount(0);
});

test("관리자가 학생으로 미리 보면 교안 관리 메뉴가 사라진다", async ({ page }) => {
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  await expect(page.getByRole("button", { name: "교안 만들기", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "학생", exact: true }).click();
  await page.locator("nav a[href*='lessons'], nav button").filter({ hasText: "교안" }).first().click();
  await expect(page.getByTestId("lesson-library")).toBeVisible();
  await expect(page.getByRole("button", { name: /교안 만들기|교안 추가|외부 교안 등록|학습 현황|교안 연결 관리/ })).toHaveCount(0);
});
