import { expect, expectDialogFitsViewport, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

test("관리자는 과정 정보만 저장하고 교안 연결 화면으로 이동한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/curriculum?view=catalog"); await loginAs(page, "관리자");
  await expect(page.getByRole("tab", { name: "과정 목록" })).toBeVisible();
  await page.getByRole("button", { name: "Python C1 수정" }).click();
  const dialog = page.getByRole("dialog", { name: "과정 수정" });
  await expect(dialog.getByLabel(/코드/)).toHaveCount(0);
  await dialog.getByLabel("설명").fill("서버 기반 개정 수업");
  await expect(dialog.getByRole("link", { name: "교안 연결 관리에서 순서와 학생 공개 설정하기" })).toHaveAttribute("href", "/lessons?view=links&course=71");
  await dialog.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("과정을 저장했습니다")).toBeVisible();
  expect(mock.getCurriculumMutations()[0]).toEqual({ path: "/api/v1/academic/courses/71", body: expect.not.objectContaining({ code: expect.anything() }) });
  expect(mock.getCurriculumMutations()).toHaveLength(1);
  await expect(page.getByRole("row", { name: /Python C1/ })).toContainText("연결 관리");
});

test("관리자는 다른 과정에서 만든 교안도 연결 교안으로 선택한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { includeSecondCurriculumCourse: true });
  await page.goto("/curriculum?view=catalog"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "Python C2 수정" }).click();

  const dialog = page.getByRole("dialog", { name: "과정 수정" });
  await dialog.getByRole("link", { name: "교안 연결 관리에서 순서와 학생 공개 설정하기" }).click();
  await page.getByRole("button", { name: "교안 추가", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "교안 연결 추가" });
  await expect(picker.getByRole("checkbox", { name: /파이썬 기초 학습 순서/ })).toHaveCount(1);
  await picker.getByRole("checkbox", { name: /파이썬 기초 학습 순서/ }).check();
  await picker.getByRole("button", { name: "선택한 교안 추가" }).click();
  await expect(picker).toHaveCount(0);
  await expect(page.getByRole("region", { name: "순서 있는 연결 목록" })).toContainText("파이썬 기초 학습 순서");
});

test("과정 안의 트랙과 재사용 수업을 노드 흐름으로 편집한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { includeSecondCurriculumCourse: true });
  await page.goto("/curriculum?view=catalog"); await loginAs(page, "관리자"); await page.getByRole("tab", { name: "로드맵 편집" }).click();
  await expect(page.getByRole("navigation", { name: "학습 과정 선택" }).getByText("정규 수업 과정")).toBeVisible();
  await expect(page.getByText("파이썬", { exact: true })).toBeVisible();
  await expect(page.getByText("파이썬 심화", { exact: true })).toBeVisible();
  await expect(page.getByText("Python C1", { exact: true })).toHaveCount(2);
  await expect(page.getByText(/다음 트랙.*파이썬 심화/)).toBeVisible();
});

test("학생 학습 탭은 로드맵을 읽기만 하고 위치 변경은 학생 배치로 보낸다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { includeSecondCurriculumProgram: true, progressGetDelayMs: 250, studentCurrentStageId: 191 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("button", { name: "학습", exact: true }).click();
  // 늦게 도착한 진도도 실제 수강 로드맵으로 보여 주되, 단계는 버튼이 아니다.
  await expect(page.locator("article[aria-current=step]")).toContainText("Python 정규 과정 C1");
  await expect(page.getByRole("group", { name: "학생 로드맵" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /예정.*Python C1/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "학생 배치에서 위치 바꾸기" })).toHaveAttribute("href", "/curriculum?view=placements&student=4");
  expect(mock.getCurriculumMutations().filter(m => m.path.endsWith("/current-stage"))).toHaveLength(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("트랙 추가와 수업 추가는 과정 범위 endpoint를 사용한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/curriculum?view=catalog"); await loginAs(page, "관리자"); await page.getByRole("tab", { name: "로드맵 편집" }).click();
  await page.getByRole("button", { name: "트랙 추가", exact: true }).click();
  await page.getByRole("dialog", { name: "새 트랙 추가" }).getByLabel("트랙명").fill("프로젝트");
  await page.getByRole("dialog", { name: "새 트랙 추가" }).getByRole("button", { name: "저장", exact: true }).click();
  expect(mock.getCurriculumMutations().at(-1)?.path).toBe("/api/v1/learning-paths/programs/61/tracks");
  await page.getByRole("button", { name: "파이썬 수업 추가" }).click();
  const stageDialog = page.getByRole("dialog", { name: "트랙에 수업 추가" });
  await expect(stageDialog.getByLabel(/코드/)).toHaveCount(0);
  await stageDialog.getByRole("button", { name: "저장", exact: true }).click();
  expect(mock.getCurriculumMutations().at(-1)).toEqual({ path: "/api/v1/learning-paths/programs/61/tracks/81/stages", body: expect.objectContaining({ courseId: 71, sequence: 3 }) });
});

test("과정과 트랙 편집 모달은 태블릿 화면과 키보드 포커스를 보존한다", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto("/curriculum?view=catalog"); await loginAs(page, "관리자");
  const edit = page.getByRole("button", { name: "Python C1 수정" }); await edit.focus(); await edit.click();
  const dialog = page.getByRole("dialog", { name: "과정 수정" }); await expectDialogFitsViewport(page, dialog);
  await page.keyboard.press("Escape"); await expect(edit).toBeFocused();
  const courseTab = page.getByRole("tab", { name: "과정 목록" }); await courseTab.focus(); await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "로드맵 편집" })).toBeFocused();
});

test("모바일에서 과정명과 노드가 잘리거나 페이지를 밀어내지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/curriculum?view=catalog"); await loginAs(page, "관리자"); await page.getByRole("tab", { name: "로드맵 편집" }).click();
  await expect(page.getByText("기초부터 심화까지 이어지는 과정", { exact: true }).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("학생은 flat 과정 API 없이 본인에게 배정된 과정과 상태만 본다", async ({ page }) => {
  const requested: string[] = []; page.on("request", (request) => requested.push(new URL(request.url()).pathname));
  await page.unroute("**/api/v1/**"); await installAuthMock(page);
  await page.goto("/progress"); await loginAs(page, "샘플학생01");
  await page.getByText("기존 학습 이력", { exact: true }).click();
  await expect(page.getByText("샘플학생01 학습 로드맵")).toBeVisible();
  await expect(page.getByText("정규 수업 과정", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("수강 중", { exact: true })).toBeVisible();
  await expect(page.getByText("예정", { exact: true }).first()).toBeVisible();
  expect(requested.some((path) => path.endsWith("/learning-paths/programs"))).toBe(false);
});

test("직원은 과정 구조를 읽을 수 있지만 편집하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { capabilities: ["SCHEDULE_EDIT"] });
  await page.goto("/curriculum?view=catalog"); await loginWithCredentials(page, "staff");
  await page.getByRole("tab", { name: "로드맵 편집" }).click();
  await expect(page.getByText("정규 수업 과정", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "과정 추가", exact: true })).toHaveCount(0);
  expect(mock.getCurriculumMutations()).toEqual([]);
});

for (const width of [1280, 390]) test(`${width}px 학생의 홈과 학습 단계는 미배정 상태와 배정된 수업을 구분한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  let announcementRequests = 0;
  page.on("request", request => { if (new URL(request.url()).pathname.endsWith("/announcements")) announcementRequests++; });
  let assigned = false;
  await page.route("**/learning-paths/students/4", route => assigned ? route.fallback() : route.fulfill({
    json: { studentId: 4, currentStage: null, recommendedStage: null, latestAttemptId: null, version: 0, programs: [] },
  }));
  const empty = page.getByText("아직 배정된 학습 단계가 없습니다.", { exact: false });
  await page.goto("/progress"); await loginAs(page, "샘플학생01");
  await page.getByText("기존 학습 이력", { exact: true }).click();
  await expect(empty).toBeVisible();
  expect(announcementRequests).toBe(0);
  expect(await empty.evaluate(node => node.getBoundingClientRect().right <= innerWidth)).toBeTruthy();
  // 게시된 커리큘럼이 있으면 학생 홈은 기존 학습 단계 대신 커리큘럼 위치를 보여 준다(#558).
  await page.goto("/dashboard");
  await expect(page.getByRole("list", { name: "학습 위치" }).locator("[aria-current=step]")).toContainText("Python AI Studio 1");
  await expect(empty).toHaveCount(0);
  assigned = true;
  for (const route of ["/progress"]) {
    await page.goto(route);
    await page.getByText("기존 학습 이력", { exact: true }).click();
    const book = page.getByRole("button", { name: "Python C1 for와 while 교안 열기", exact: true });
    await expect(book).toHaveAttribute("aria-current", "step");
    await expect(book.getByText("교안 열기", { exact: true })).toBeVisible();
    await book.click();
    await expect(page).toHaveURL(/\/lessons\?collection=601/);
    await expect(empty).toHaveCount(0);
  }
});
