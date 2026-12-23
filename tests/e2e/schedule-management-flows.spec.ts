import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("관리자의 전체 시간표 상세에는 서버가 허용한 roster를 표시한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "관리자");
  await page.getByRole("link", { name: "시간표", exact: true }).click();
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await page.locator('[data-class-id="46007"]').getByRole("button").filter({ hasText: "토요 파이썬" }).click();
  await expect(page.getByRole("complementary", { name: "학기 수업 패널" }).getByRole("link", { name: "샘플학생01" })).toHaveAttribute("href", /students.*view=profile/);
  await expect(page.getByText("담당 밖 학생 정보를 표시하지 않습니다.")).toHaveCount(0);
});

test("관리자는 실제 회차를 월간 달력에서 날짜별로 확인하고 상세를 연다", async ({ page }) => {
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "월간 달력", exact: true }).click();

  const calendar = page.getByRole("article", { name: "월간 시간표" });
  await expect(calendar.getByText("2026년 8월", { exact: true })).toBeVisible();
  await expect(calendar.getByRole("button", { name: "2026-08-22 수업 3개" })).toBeVisible();
  const monthlySession = calendar.getByRole("button", { name: "10:00 토요 파이썬 정규 수업 예정" });
  await expect(monthlySession).toBeVisible();
  await monthlySession.hover();
  await expect(monthlySession).toHaveCSS("cursor", "pointer");
  expect((await monthlySession.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await monthlySession.click();
  await expect(page.getByRole("dialog", { name: "수업 회차 상세" })).toContainText("샘플학생01");
  await page.getByRole("dialog", { name: "수업 회차 상세" }).getByRole("button", { name: "닫기", exact: true }).last().click();
  const agenda = calendar.getByRole("region", { name: "2026-08-22 일정" });
  await expect(agenda.getByRole("button").filter({ hasText: "토요 파이썬" })).toBeVisible();
  await agenda.getByRole("button").filter({ hasText: "토요 파이썬" }).click();
  await expect(page.getByRole("dialog", { name: "수업 회차 상세" })).toContainText("샘플학생01");
});

test("관리자는 시간표에서 학생별 명시적인 작업으로 추가와 이동을 구분한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/schedule");
  await loginAs(page, "관리자");

  await page.getByRole("button", { name: "토요일", exact: true }).click();
  const assignmentToggle = page.getByRole("button", { name: "학생 배정", exact: true });
  await assignmentToggle.focus();
  await assignmentToggle.press("Enter");
  await page.getByRole("button").filter({ hasText: "토요 파이썬" }).click();

  const drawer = page.getByRole("region", { name: "시간표 학생 배정" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText("수강생 1명")).toBeVisible();
  await expect(drawer.getByLabel("배정할 학생 검색")).toHaveCount(0);
  await drawer.getByRole("button", { name: "학생 추가" }).click();
  await expect(drawer.getByRole("checkbox")).toHaveCount(0);
  const newStudent = drawer.getByRole("listitem").filter({ hasText: "김코딩" });
  await newStudent.getByRole("button", { name: /김코딩/ }).click();
  await newStudent.getByRole("button", { name: "이 수업에 추가" }).click();

  await expect(drawer.getByText("학생 배정을 저장했습니다.")).toBeVisible();
  expect(mock.getScheduleMutations()).toContainEqual(expect.objectContaining({
    path: "/api/v1/academic/classes/46007/enrollments",
    body: expect.objectContaining({
      studentId: 5,
      effectiveDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      idempotencyKey: expect.any(String),
    }),
  }));

  const enrolledStudent = drawer.getByRole("listitem").filter({ hasText: "이동학생" });
  await enrolledStudent.getByRole("button", { name: /화요 Python C1/ }).click();
  await expect(enrolledStudent.getByRole("button", { name: "유지하고 추가" })).toBeVisible();
  await expect(enrolledStudent.getByRole("button", { name: "이 수업으로 이동" })).toBeVisible();
  await enrolledStudent.getByRole("button", { name: "이 수업으로 이동" }).click();
  await expect.poll(() => mock.getScheduleMutations()).toContainEqual(expect.objectContaining({
    path: "/api/v1/academic/classes/46007/enrollment-transfers",
    body: expect.objectContaining({ source: { enrollmentId: 906, sourceVersion: 2 } }),
  }));
  expect(mock.getScheduleMutations().at(-1)?.body).not.toHaveProperty("reason");
});

for (const width of [390, 1280]) {
  test(`${width}px 학생 후보 조회 실패 후 현재 수업에서 다시 불러온다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await page.goto("/schedule");
    await loginAs(page, "관리자");
    await page.getByRole("button", { name: "토요일", exact: true }).click();
    if (width === 390) await page.getByRole("button", { name: "시간표 더보기" }).click();
    await page.getByRole("button", { name: "학생 배정", exact: true }).click();
    await page.getByRole("button").filter({ hasText: "토요 파이썬" }).click();
    const drawer = page.getByRole("region", { name: "시간표 학생 배정" });
    const path = "**/academic/classes/46007/enrollment-candidates**";
    await page.route(path, route => route.abort());
    await drawer.getByRole("button", { name: "학생 추가" }).click();
    const retry = drawer.getByRole("button", { name: "다시 불러오기" });
    await expect(retry).toBeEnabled();
    const box = (await retry.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    await expect(drawer.getByRole("listitem")).toHaveCount(0);
    await page.unroute(path);
    await retry.press("Enter");
    await expect(drawer.getByRole("alert")).toHaveCount(0);
    await expect(drawer.getByRole("button", { name: /김코딩/ })).toBeEnabled();
  });
}

test("학생 추가 충돌은 최신 명단을 재조회한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { assignmentConflictOnce: true });
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await page.getByRole("button", { name: "학생 배정", exact: true }).click();
  await page.getByRole("button").filter({ hasText: "토요 파이썬" }).click();

  const drawer = page.getByRole("region", { name: "시간표 학생 배정" });
  await drawer.getByRole("button", { name: "학생 추가" }).click();
  await drawer.getByRole("button", { name: /김코딩/ }).click();
  await drawer.getByRole("listitem").filter({ hasText: "김코딩" }).getByRole("button", { name: "이 수업에 추가" }).click();

  await expect(drawer.getByRole("alert")).toContainText("최신 명단을 다시 불러왔습니다");
});

test("관리자는 수업 생성·전체 수정·학기 복제를 서버 확정 뒤 반영한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/schedule"); await loginAs(page, "관리자");

  await page.getByRole("button", { name: "학기·보기 설정" }).click();
  await expect(page.getByLabel("조회할 시간표 선택", { exact: true })).toHaveValue("101");
  await page.getByRole("button", { name: "학기 관리", exact: true }).click();
  await page.getByLabel("시간표 제목").fill("2026 가을학기 운영본");
  await page.getByRole("button", { name: "학기 정보 저장" }).click();
  await expect(page.getByText("2026 가을학기 운영본 학기 정보를 수정했습니다.")).toBeVisible();

  await page.getByRole("button", { name: "수업 추가", exact: true }).click();
  let dialog = page.getByRole("dialog", { name: "새 수업 추가" });
  const box = await dialog.boundingBox(); expect(box).not.toBeNull(); expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(390); expect(box!.height).toBeLessThanOrEqual(844);
  await expect(dialog.getByLabel("과정 선택")).toHaveValue("stage:91");
  await expect(dialog.getByRole("option", { name: "Python AI Studio 1 · 정규 수업 과정 · 파이썬", exact: true })).toHaveCount(1);
  await dialog.getByLabel("반 이름").fill("토요 Python C1 신규반"); await dialog.getByLabel("강의실").fill("LAB 3");
  await dialog.getByRole("button", { name: "수업 추가" }).click();
  await expect(page.getByText("토요 Python C1 신규반 수업을 추가했습니다.")).toBeVisible();

  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await page.getByRole("group", { name: "토요 파이썬 수업", exact: true }).getByRole("button").filter({ hasText: "토요 파이썬" }).click();
  await page.getByRole("button", { name: "학기 수업 편집", exact: true }).click();
  dialog = page.getByRole("form", { name: "학기 수업 편집" }); await dialog.getByLabel("반 이름").fill("토요 파이썬 심화"); await dialog.getByRole("button", { name: "학기 반 저장" }).click();
  await expect(page.getByText("토요 파이썬 심화 수업을 수정했습니다.")).toBeVisible();

  await page.getByRole("button", { name: "학기·보기 설정" }).click();
  await page.getByRole("button", { name: "학기 관리", exact: true }).click();
  await page.getByRole("button", { name: "학기 시간표 복제" }).click(); dialog = page.getByRole("dialog", { name: "학기 시간표 복제" });
  await dialog.getByLabel("새 학기 이름").fill("2027 봄학기"); await dialog.getByLabel("새 학기 시작일").fill("2027-03-02"); await dialog.getByRole("button", { name: "새 학기로 복제" }).click();
  await expect(page.getByText("2027 봄학기: 수업 3개 · 학생 6명 배정 8건을 복제했습니다. 퇴원생 1명 제외.")).toBeVisible();

  expect(mock.getScheduleMutations()).toEqual([
    expect.objectContaining({ path: "/api/v1/academic/semesters/101", body: expect.objectContaining({ name: "2026 가을학기 운영본", version: 0 }) }),
    expect.objectContaining({ path: "/api/v1/academic/classes", body: expect.objectContaining({ semesterId: 101, courseId: 71, learningStageId: 91, name: "토요 Python C1 신규반", room: "LAB 3" }) }),
    expect.objectContaining({ path: "/api/v1/academic/classes/46007", body: expect.objectContaining({ name: "토요 파이썬 심화", version: 3 }) }),
    expect.objectContaining({ path: "/api/v1/academic/semesters/101/copies", body: expect.objectContaining({ name: "2027 봄학기", startDate: "2027-03-02" }) }),
  ]);
});

test("시간표 조회 선택은 기본 학기를 바꾸지 않고 관리자가 명시적으로 설정한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { includeSecondScheduleSemester: true });
  await page.goto("/schedule");
  await loginAs(page, "관리자");

  const semesterSelect = page.getByLabel("조회할 시간표 선택", { exact: true });
  await expect(semesterSelect).toHaveValue("101");
  await semesterSelect.selectOption("102");
  await page.getByRole("button", { name: "학기 관리", exact: true }).click();
  await expect(page.getByRole("button", { name: "기본으로 설정", exact: true })).toBeEnabled();
  expect(mock.getScheduleMutations()).not.toContainEqual(expect.objectContaining({ path: "/api/v1/academic/default-semester" }));

  await page.getByRole("button", { name: "기본으로 설정", exact: true }).click();
  await expect(page.getByText("기본 시간표를 변경했습니다.", { exact: true })).toBeVisible();
  expect(mock.getScheduleMutations()).toContainEqual({ path: "/api/v1/academic/default-semester", body: { semesterId: 102 } });
});

test("관리자는 빈 시간표 셀에서 요일·시각·강사를 채워 수업을 추가한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/schedule");
  await loginAs(page, "관리자");

  await page.getByRole("button", { name: "강사별", exact: true }).click();
  await page.getByRole("button", { name: "평일", exact: true }).click();
  const emptySlot = page.getByRole("button", { name: "월요일 15:00 Young 강사 수업 추가" });
  await expect(emptySlot).toBeVisible();
  await emptySlot.focus();
  await expect(emptySlot).toBeFocused();
  await emptySlot.press("Enter");

  const editor = page.getByRole("form", { name: "학기 수업 추가" });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(editor.getByLabel("반 이름")).toBeFocused();
  await expect(editor.getByLabel("과정 선택")).toHaveValue("stage:91");
  await editor.getByLabel("반 이름").fill("월요 Python C1");
  await editor.getByLabel("반 이름").press("Enter");

  await expect(page.getByText("월요 Python C1 수업을 추가했습니다.")).toBeVisible();
  expect(mock.getScheduleMutations()).toContainEqual(expect.objectContaining({
    path: "/api/v1/academic/classes",
    body: expect.objectContaining({ dayOfWeek: "MONDAY", startTime: "15:00", instructorId: 2, name: "월요 Python C1" }),
  }));
});

test("관리자는 수업 수정에서 기록 보존 안내를 확인한 뒤 시간표 수업을 폐강한다", async ({ page }) => {
  const mock = await installAuthMock(page);
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await page.getByRole("group", { name: "토요 파이썬 수업", exact: true }).getByRole("button").filter({ hasText: "토요 파이썬" }).click();
  await page.getByRole("button", { name: "학기 수업 편집", exact: true }).click();

  await page.getByRole("button", { name: "전체 설정" }).click();
  const editDialog = page.getByRole("dialog", { name: "수업 수정" });
  await editDialog.getByRole("button", { name: "반 폐강" }).click();
  const confirmDialog = editDialog.getByRole("region", { name: "반 폐강 확인" });
  await expect(confirmDialog).toContainText("지난 출결·수업 기록은 그대로 남습니다");
  await confirmDialog.getByRole("button", { name: "반 폐강" }).click();

  await expect(page.getByText("토요 파이썬 반을 폐강했습니다.")).toBeVisible();
  await expect(page.getByRole("button").filter({ hasText: "토요 파이썬" })).toHaveCount(0);
  expect(mock.getScheduleMutations()).toContainEqual({
    path: "/api/v1/academic/classes/46007",
    body: { version: 3 },
  });
});

test("강사 조회 전용 시간표에는 빈 셀 수업 추가 액션이 없다", async ({ page }) => {
  await page.goto("/schedule");
  await loginAs(page, "Young 강사");

  await expect(page.getByRole("button", { name: /수업 추가$/ })).toHaveCount(0);
  await expect(page.getByText("조회 전용 · 수업 변경은 관리자에게 요청하세요.")).toBeVisible();
});

test("최초 학기가 없어도 빈 학기를 만들고 바로 선택한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { emptyScheduleSemesters: true });
  await page.goto("/schedule"); await loginAs(page, "관리자");

  await expect(page.getByLabel("조회할 시간표 선택", { exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "수업 추가", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "학기 관리", exact: true }).click();
  await expect(page.getByRole("button", { name: "학기 시간표 복제" })).toBeDisabled();
  await page.getByRole("button", { name: "새 학기 만들기" }).click();
  const dialog = page.getByRole("dialog", { name: "새 학기 만들기" });
  await dialog.getByLabel("학기 이름").fill("2027 봄학기");
  await dialog.getByLabel("시작일").fill("2027-03-02");
  await dialog.getByRole("button", { name: "학기 만들기" }).click();

  await expect(page.getByText("2027 봄학기: 새 학기를 만들었습니다.")).toBeVisible();
  await expect(page.getByLabel("조회할 시간표 선택", { exact: true })).toHaveValue("103");
  await expect(page.getByRole("button", { name: "수업 추가", exact: true })).toBeEnabled();
  expect(mock.getScheduleMutations()).toContainEqual(expect.objectContaining({ path: "/api/v1/academic/semesters", body: expect.objectContaining({ name: "2027 봄학기", startDate: "2027-03-02" }) }));
});

test("시간표 version 충돌은 셀 입력을 유지하고 성공으로 표시하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { scheduleUpdateConflictOnce: true });
  await page.goto("/schedule"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await page.getByRole("group", { name: "토요 파이썬 수업", exact: true }).getByRole("button").filter({ hasText: "토요 파이썬" }).click();
  await page.getByRole("button", { name: "학기 수업 편집", exact: true }).click();
  const dialog = page.getByRole("form", { name: "학기 수업 편집" }); await dialog.getByLabel("반 이름").fill("충돌한 반 이름"); await dialog.getByRole("button", { name: "학기 반 저장" }).click();
  await expect(dialog).toBeVisible(); await expect(dialog.getByLabel("반 이름")).toHaveValue("충돌한 반 이름");
  await expect(page.getByRole("alert").first()).toBeVisible(); await expect(page.getByText(/수업을 수정했습니다/)).toHaveCount(0);
});

test("시간표 오류 후 다시 시도하면 같은 범위를 재조회한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { rejectScheduleOnce: true });
  await page.goto("/schedule");
  await loginAs(page, "Young 강사");

  await expect(page.getByRole("alert")).toContainText("시간표를 불러오지 못했습니다.");
  await expect(page.getByRole("button", { name: "전체 시간표", exact: true })).toBeVisible();
  const failedCalls = mock.getScheduleCalls();
  mock.allowSchedule();
  await page.getByRole("button", { name: "다시 시도", exact: true }).click();
  await expect(page.getByRole("button").filter({ hasText: "토요 파이썬" }).first()).toBeVisible();
  expect(mock.getScheduleCalls()).toBeGreaterThan(failedCalls);
});

test("관리자의 개발용 강사 미리보기는 API 수업을 사용한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "관리자");
  await page.getByLabel("개발용 역할 미리보기").getByRole("button", { name: "강사", exact: true }).click();

  await expect(page.getByRole("button", { name: "수업 관리", exact: true }).first()).toBeVisible();
  await expect(page.getByText("샘플학생01(초5)", { exact: true })).toBeVisible();
});

test("강사 세션은 관리자 전용 URL 접근을 기본 화면으로 되돌린다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "Young 강사");

  await page.evaluate(() => {
    window.history.pushState({}, "", "/settings");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "강사 홈" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "설정" })).toHaveCount(0);
  await expect(page.getByText("이 계정에는 해당 화면을 볼 권한이 없습니다.")).toBeVisible();
});
