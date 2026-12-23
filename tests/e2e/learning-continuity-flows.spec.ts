import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("학생은 로드맵이 없어도 저장된 다음 페이지부터 학습을 이어간다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page);
  await page.route("**/api/v1/learning-paths/students/*", async (route) => {
    await route.fulfill({ json: { studentId: 4, currentStage: null, recommendedStage: null, latestAttemptId: null, version: 0, programs: [] } });
  });
  let summaryRequests = 0;
  const chapterRequests: string[] = [];
  page.on("request", request => {
    if (/\/lessons\/\d+\/progress$/.test(request.url())) chapterRequests.push(request.url());
  });
  await page.route("**/api/v1/lessons/progress-summary", route => {
    summaryRequests++;
    return route.fulfill({ json: [{
      lessonId: 201, units: [401, 402, 403, 404].map((unitId, index) => ({
        unitId, completedAt: index < 2 ? "2026-09-12T01:00:00Z" : null,
        visitedAt: null, completedBySubmission: false, graded: true, score: null,
        answerStatuses: [], finalResult: index < 2 ? "READ" : null,
      })),
    }] });
  });
  await page.goto("/dashboard"); await loginAs(page, "샘플학생01");
  await expect(page.getByRole("heading", { name: "오늘 이어서 볼 교안", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "이어서 학습", exact: true })).toBeEnabled();
  expect(summaryRequests).toBe(1);
  expect(chapterRequests).toEqual([]);
  await page.getByRole("button", { name: "이어서 학습", exact: true }).click();
  await expect(page).toHaveURL(/collection=601&chapter=201&page=403/);
  await page.reload();
  await expect(page).toHaveURL(/page=403/);
  await expect(page.getByRole("heading", { name: "객체의 동작 표현하기", exact: true })).toBeVisible();
});

test("관리자는 캠퍼스 기본 로드맵을 저장하고 새로고침 후 유지한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/curriculum?view=catalog"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "로드맵 편집" }).click();
  await page.getByLabel("캠퍼스 기본 로드맵", { exact: true }).selectOption("61");
  await page.getByRole("button", { name: "기본 로드맵 저장", exact: true }).click();
  await expect(page.getByText("캠퍼스 기본 로드맵을 저장했습니다.", { exact: true })).toBeVisible();
  expect(mock.getCurriculumMutations().at(-1)).toEqual({ path: "/api/v1/learning-paths/programs/default", body: { programId: 61, version: 0 } });
  await page.reload(); await page.getByRole("tab", { name: "로드맵 편집" }).click();
  await expect(page.getByLabel("캠퍼스 기본 로드맵", { exact: true })).toHaveValue("61");
});

test("현재 학기 미지정은 강사에게 관리자 설정이 필요함을 알려준다", async ({ page }) => {
  await page.route("**/api/v1/academic/default-semester", async (route) => route.fulfill({ json: { semesterId: null } }));
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await expect(page.getByText("캠퍼스 현재 학기가 지정되지 않았습니다.", { exact: true })).toBeVisible();
  await expect(page.getByText(/API 연결 후/)).toHaveCount(0);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`학생 학습 진입은 ${viewport.width}px에서 버튼과 제목을 함께 보여준다`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    await page.goto("/dashboard"); await loginAs(page, "샘플학생01");
    const title = page.getByRole("heading", { name: "오늘 이어서 볼 교안", exact: true });
    const action = page.getByRole("button", { name: "이어서 학습", exact: true });
    await expect(action).toBeVisible();
    const notices = page.getByRole("article", { name: "출결·보강 일정" });
    await expect(notices.getByText(/보강 예정/)).toBeVisible();
    const neutral = await notices.getByText(/보강 예정/).evaluate(node => getComputedStyle(node).color);
    await expect(notices.getByText("결석", { exact: true })).toHaveCSS("color", neutral);
    await page.screenshot({ path: info.outputPath(`student-home-${viewport.width}.png`), fullPage: true });
    const titleBox = await title.boundingBox(); const actionBox = await action.boundingBox();
    expect(titleBox!.y).toBeLessThan(actionBox!.y);
    expect(actionBox!.y + actionBox!.height).toBeLessThanOrEqual(viewport.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test("학생 홈에서 보강 예정·완료 결석은 중립색, 미등록 결석은 경고색으로 구분한다", async ({ page }, info) => {
  const absence = { className: "토요 파이썬", attendanceStatus: "ABSENT" };
  await page.route("**/api/v1/dashboard", route => route.fulfill({ json: {
    role: "STUDENT", date: "2026-08-25", availableLessonCount: 0, pendingAssessmentCount: 0,
    classes: [], progress: [], enrolledCourses: [],
    attendanceNotices: [
      { ...absence, sessionId: 1, sessionDate: "2026-08-22", makeupStatus: null, makeupDate: null },
      { ...absence, sessionId: 2, sessionDate: "2026-08-15", makeupStatus: "SCHEDULED", makeupDate: "2026-08-29" },
      { ...absence, sessionId: 3, sessionDate: "2026-08-08", makeupStatus: "COMPLETED", makeupDate: "2026-08-12" },
    ],
  } }));
  await page.goto("/dashboard"); await loginAs(page, "샘플학생01");
  const notices = page.getByRole("article", { name: "출결·보강 일정" });
  const badge = (status: string) => notices.getByRole("listitem").filter({ hasText: status }).getByText("결석", { exact: true });
  const scheduled = badge("보강 예정");
  await expect(scheduled).toBeVisible();
  const neutral = await scheduled.evaluate(node => {
    const style = getComputedStyle(node);
    return { color: style.color, background: style.backgroundColor };
  });
  const completed = badge("보강 완료");
  await expect(completed).toHaveCSS("color", neutral.color);
  await expect(completed).toHaveCSS("background-color", neutral.background);
  const unregistered = badge("보강 일정이 등록되지 않았습니다.");
  await expect(unregistered).toHaveCSS("color", "rgb(138, 61, 40)");
  await expect(unregistered).toHaveCSS("background-color", "rgb(255, 240, 232)");
  for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1280, height: 720 }]) {
    await page.setViewportSize(viewport);
    await page.screenshot({ path: info.outputPath(`makeup-${viewport.width}.png`), fullPage: true });
  }
});
