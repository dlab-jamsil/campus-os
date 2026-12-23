import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("강사 로그인 후 URL과 뒤로가기가 메뉴 이동을 반영한다", async ({ page }) => {
  const scheduleRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith("/academic/schedule") && url.searchParams.get("semesterId") === "101") {
      scheduleRequests.push(url.search);
    }
  });
  await page.goto("/schedule");
  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();

  await loginAs(page, "Young 강사");
  await expect(page).toHaveURL(/\/schedule$/);
  await expect(page.getByRole("heading", { name: "내 시간표" })).toBeVisible();
  await expect(page.getByRole("button").filter({ hasText: "토요 파이썬" }).first()).toBeVisible();
  expect(scheduleRequests.length).toBeGreaterThan(0);
  expect(new Set(scheduleRequests).size).toBe(scheduleRequests.length);

  await page.getByRole("link", { name: "대시보드", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/schedule$/);
});

test("토요일 전담 강사는 토요일 내 시간표로 시작하고 전체 시간표를 볼 수 있다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("link", { name: "시간표", exact: true }).click();

  await expect(page.getByRole("button", { name: "토요일", exact: true })).toBeVisible();
  await expect(page.getByText("10:00 ~ 12:00", { exact: true })).toBeVisible();
  await expect(page.getByText("Young", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button").filter({ hasText: "토요 파이썬" })).toHaveCount(1);
  await expect(page.getByRole("button").filter({ hasText: "토요 파이썬" }).first()).toHaveAttribute("data-course-tone", "blue");
  await expect(page.getByTitle("과정 보드 색상").first()).toContainText("Python AI Studio 1");
  await expect(page.getByRole("button", { name: "수정 저장", exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "전체 시간표", exact: true }).click();
  await expect(page.getByText("Hyun", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("James", { exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("담당 수업이 없는 강사도 빈 상태에서 전체 시간표로 전환할 수 있다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { emptyMineSchedule: true });
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("link", { name: "시간표", exact: true }).click();
  await page.getByRole("button", { name: "토요일", exact: true }).click();

  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await expect(page.getByText("10:00 ~ 12:00", { exact: true }).first()).toBeVisible();
  await expect(page.getByLabel("수업 없음").first()).toBeVisible();
  await page.getByRole("button", { name: "평일", exact: true }).click();
  await expect(page.getByText("15:00 ~ 17:00", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "전체 시간표", exact: true }).click();
  await expect(page.getByText("Hyun", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("James", { exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("실제 강사는 담당 시간표 API의 수업만 보고 다른 강사의 roster를 보지 않는다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("link", { name: "시간표", exact: true }).click();

  await expect(page.getByRole("button").filter({ hasText: "토요 파이썬" }).first()).toBeVisible();
  await expect(page.getByText("Hyun", { exact: true })).toHaveCount(0);
  await page.getByRole("button").filter({ hasText: "토요 파이썬" }).first().click();
  await expect(page.getByRole("complementary", { name: "학기 수업 패널" }).getByText("샘플학생01", { exact: true })).toBeVisible();
  await expect(page.getByText(/^(반|회차) ID$/)).toHaveCount(0);
});

test("반복 정규 수업은 학기 반 카드 하나로 표시한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("link", { name: "시간표", exact: true }).click();

  const classCard = page.getByRole("button").filter({ hasText: "토요 파이썬" });
  await expect(classCard).toHaveCount(1);
  await expect(classCard).not.toContainText("학기 정규 수업");
  await expect(classCard).not.toContainText("8/29");
});

test("수업 상세 패널은 모바일 viewport 안에서 내용과 닫기 동작을 유지한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "메뉴 열기", exact: true }).click();
  await page.getByRole("link", { name: "시간표", exact: true }).click();
  await page.getByRole("button").filter({ hasText: "토요 파이썬" }).first().click();

  const dialog = page.getByRole("complementary", { name: "학기 수업 패널" });
  await expect(dialog).toBeVisible();
  expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(390);
  await expect(dialog.getByText(/^(반|회차) ID$/)).toHaveCount(0);
  await expect(dialog.getByText("강의실", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(dialog).toHaveCount(0);
});

test("전체 시간표를 본 뒤에도 강사 홈은 담당 회차 roster를 유지한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await expect(page.getByText("샘플학생01(초5)", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "시간표", exact: true }).click();
  await page.getByRole("button", { name: "전체 시간표", exact: true }).click();
  await expect(page.getByText("Hyun", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "대시보드", exact: true }).click();

  await expect(page.getByText("샘플학생01(초5)", { exact: true })).toBeVisible();
});

test("강사 대시보드는 시간표 화면의 조회 학기와 무관하게 기본 학기를 사용한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { includeSecondScheduleSemester: true });
  await page.goto("/schedule");
  await loginAs(page, "Young 강사");

  await page.getByLabel("조회할 시간표 선택", { exact: true }).selectOption("102");
  await page.getByRole("link", { name: "대시보드", exact: true }).click();
  await expect(page.getByRole("button", { name: "수업 관리", exact: true }).first()).toBeVisible();
  expect(mock.getScheduleUrls().some((url) => new URL(url).searchParams.get("semesterId") === "101" && new URL(url).searchParams.get("scope") === "mine")).toBe(true);
});

test("강사 홈은 서버 수업일과 휴강일을 선택하고 같은 날짜 출결을 조회한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.route("**/api/v1/academic/semesters", async (route) => route.fulfill({ json: [{ id: 101, name: "2026 가을학기", startDate: "2026-08-01", weekCount: 11, excludedDates: ["2026-08-29"], memo: null, version: 0 }] }));
  await page.goto("/");
  await loginAs(page, "Young 강사");

  await expect(page.getByRole("button", { name: "수업 관리", exact: true })).toBeVisible();
  await expect.poll(() => mock.getAttendanceDates().at(-1)).toBe("2026-08-22");

  await page.getByLabel("내 수업 날짜", { exact: true }).selectOption("2026-08-29");
  await expect(page.getByText("휴강일입니다.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "수업 관리", exact: true })).toHaveCount(0);
  await expect.poll(() => mock.getAttendanceDates().at(-1)).toBe("2026-08-29");

  await page.getByRole("button", { name: "오늘·다음 수업", exact: true }).click();
  await expect(page.getByLabel("내 수업 날짜", { exact: true })).toHaveValue("2026-08-22");
  await expect(page.getByRole("button", { name: "수업 관리", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "오늘·다음 수업", exact: true })).toHaveCount(0);
  await expect.poll(() => mock.getAttendanceDates().at(-1)).toBe("2026-08-22");
});
