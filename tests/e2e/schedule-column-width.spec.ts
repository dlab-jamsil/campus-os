import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("강사 한 명의 시간표는 넓은 화면에서도 수업 열 너비를 유지한다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/schedule");
  await loginAs(page, "Young 강사");
  const board = page.getByRole("region", { name: "토요일 강사별 시간표" });
  const header = board.getByText(/^Young\s*내 수업$/);
  await expect(header).toHaveCSS("width", "240px");
  expect(await board.evaluate(el => el.scrollWidth)).toBe(await board.evaluate(el => el.clientWidth));
  await page.setViewportSize({ width: 768, height: 900 });
  await expect(header).toHaveCSS("width", "240px");
});

test("한 수업의 학생 이름표 두 개가 한 줄에 들어가고 명단 편집 중에도 열 너비가 유지된다", async ({ page }, info) => {
  const students = ["김민준", "이서연"].map((studentName, index) => ({
    enrollmentId: 902 + index, enrollmentVersion: 0, studentId: 4 + index, studentName,
    grade: "초5", status: "ENROLLED", effectiveFrom: "2026-08-24",
  }));
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { scheduleRoster: students });
  await page.route("**/academic/classes/46007/roster", route =>
    route.fulfill({ json: { classId: 46007, activeCount: students.length, items: students } }));
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "강사별", exact: true }).click();
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  const board = page.getByRole("region", { name: "토요일 강사별 시간표" });
  const card = board.getByRole("group", { name: "토요 파이썬 수업" });
  const first = card.getByText(students[0].studentName, { exact: true });
  const second = card.getByText(students[1].studentName, { exact: true });
  await expect(second).toBeVisible();
  const firstBox = (await first.boundingBox())!;
  const secondBox = (await second.boundingBox())!;
  expect(firstBox.y).toBe(secondBox.y);
  expect(firstBox.x + firstBox.width).toBeLessThan(secondBox.x);
  await page.screenshot({ path: info.outputPath("timetable-desktop.png") });
  const cardWidth = (await card.boundingBox())!.width;
  await card.getByRole("button", { name: "학생 명단 편집" }).click();
  await expect(card.getByText("학생 2명")).toBeVisible();
  await expect(card.getByText("초5", { exact: true })).toHaveCount(2);
  await expect(card.getByRole("link", { name: "김민준" })).toHaveAttribute("href", "/students?student=4&view=profile");
  await expect(card.getByRole("button", { name: "김민준 초5 정규 수강에서 제외" })).toBeVisible();
  const add = card.getByRole("button", { name: "학생 추가", exact: true });
  await expect(add).toBeFocused();
  await expect(card.getByRole("combobox")).toHaveCount(0);
  for (const width of [1280, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await card.screenshot({ path: info.outputPath(`roster-${width}.png`) });
    expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await add.click();
  await expect(card.getByRole("combobox")).toBeFocused();
  expect((await card.boundingBox())!.width).toBe(cardWidth);
  await expect(board.getByText("Young", { exact: true })).toHaveCSS("width", "240px");
});

test("시간표 메뉴를 접어 모든 강사를 보고 좁은 화면에서도 요일과 시간을 고정해 편집한다", async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route("**/api/v1/accounts/instructors", route => route.fulfill({ json:
    ["Anna", "Ben", "Cole", "Zoe"].map((displayName, i) => ({
      id: 100 + i, campusId: 1, loginId: displayName.toLowerCase(), displayName, role: "INSTRUCTOR",
      status: "ACTIVE", capabilities: [], studentId: null, active: true, locked: false, temporaryPassword: false, version: 0,
    })),
  }));
  await page.goto("/schedule?columns=instructor");
  await loginAs(page, "관리자");
  for (const view of ["평일", "토요일"]) {
    await page.getByRole("button", { name: view, exact: true }).click();
    const board = page.getByRole("region", { name: view + " 강사별 시간표" });
    await board.evaluate(el => { el.scrollLeft = 0; });
    const time = board.getByText("시간", { exact: true });
    const day = board.getByText("요일", { exact: true });
    const last = board.getByText("Zoe", { exact: true });
    const sidebar = page.getByRole("complementary", { name: "주 메뉴" });
    await page.getByRole("button", { name: "왼쪽 메뉴 접기" }).click();
    await expect(sidebar).toBeHidden();
    await expect(last).toBeInViewport({ ratio: 1 });
    expect(await board.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    await page.screenshot({ path: info.outputPath(view + "-wide.png") });
    await board.getByRole("button", { name: /Zoe 강사 수업 추가/ }).first().click();
    await expect(page.getByLabel("반 이름")).toBeFocused();
    await page.getByLabel("반 이름").press("Escape");
    await page.getByRole("button", { name: "왼쪽 메뉴 펼치기" }).click();
    await expect(sidebar).toBeVisible();
    await page.setViewportSize({ width: 768, height: 720 });
    await expect(page.getByRole("button", { name: "왼쪽 메뉴 접기" })).toHaveCount(0);
    const timeLeft = (await time.boundingBox())!.x;
    const dayLeft = view === "평일" ? (await day.boundingBox())!.x : undefined;
    await board.focus();
    await board.press("ArrowRight");
    await expect.poll(() => board.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    await board.evaluate(el => { el.scrollLeft = el.scrollWidth; });
    await expect(last).toBeInViewport({ ratio: 1 });
    expect((await time.boundingBox())!.x).toBe(timeLeft);
    if (dayLeft !== undefined) expect((await day.boundingBox())!.x).toBe(dayLeft);
    await board.getByRole("button", { name: /Zoe 강사 수업 추가/ }).first().click();
    await expect(page.getByLabel("반 이름")).toBeFocused();
    await expect(last).toHaveCSS("width", "240px");
    await expect(board.getByText("Young", { exact: true })).toHaveCSS("width", "240px");
    await page.getByLabel("반 이름").press("Escape");
    await page.setViewportSize({ width: 1280, height: 720 });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("빈 칸의 추가 표시는 마우스를 올리거나 키보드로 이동할 때 드러나고 빈 행은 낮게 유지한다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "강사별", exact: true }).click();
  // 토요일에는 토요일 보기로 열리므로 평일 보기를 직접 고른다.
  await page.getByRole("button", { name: "평일", exact: true }).click();
  const board = page.getByRole("region", { name: "평일 강사별 시간표" });
  const add = board.getByRole("button", { name: /월요일 15:00 Hyun 강사 수업 추가/ });
  const icon = add.locator("svg");
  await expect(add).toBeVisible();
  await expect(icon).toHaveCSS("opacity", "0");
  await add.hover();
  await expect(icon).toHaveCSS("opacity", "1");
  await page.mouse.move(0, 0);
  await expect(icon).toHaveCSS("opacity", "0");
  await add.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(add).toBeFocused();
  await expect(icon).toHaveCSS("opacity", "1");
  const box = (await add.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeLessThanOrEqual(50);
});

test.describe("터치 환경", () => {
  test.use({ viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true });
  test("빈 칸의 추가 표시를 계속 보여준다", async ({ page }) => {
    await page.goto("/schedule");
    await loginAs(page, "관리자");
    await page.getByRole("button", { name: "강사별", exact: true }).click();
    await page.getByRole("button", { name: "평일", exact: true }).click();
    const add = page.getByRole("button", { name: /월요일 15:00 Hyun 강사 수업 추가/ });
    await expect(add.locator("svg")).toHaveCSS("opacity", "1");
  });
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 관리자 시간표는 강사별로 시작해 선택을 기억하고 빈 강의실 칸에서 강의실을 채워 수업을 추가한다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.unroute("**/api/v1/**");
    const mock = await installAuthMock(page);
    await page.goto("/schedule");
    await loginAs(page, "관리자");
    await page.getByRole("button", { name: "토요일", exact: true }).click();
    if (viewport.width === 390) await page.getByRole("button", { name: "학기·보기 설정" }).click();
    await expect(page.getByRole("button", { name: "강사별", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "강의실별", exact: true }).click();
    await page.goto("/schedule");
    await page.getByRole("button", { name: "토요일", exact: true }).click();
    if (viewport.width === 390) await page.getByRole("button", { name: "학기·보기 설정" }).click();
    await expect(page.getByRole("button", { name: "강의실별", exact: true })).toHaveAttribute("aria-pressed", "true");
    const board = page.getByRole("region", { name: "토요일 강의실별 시간표" });
    if (viewport.width === 390) {
      await expect(board.getByRole("group", { name: "토요 파이썬 수업" })).toBeVisible();
      await page.getByRole("button", { name: "전체 표 보기" }).click();
      await expect(page.getByRole("dialog")).toBeHidden();
    }
    const head = board.getByText("LAB 1", { exact: true });
    await expect(head).toHaveCSS("width", "240px");
    const time = board.getByText("시간", { exact: true });
    expect((await time.boundingBox())!.x + (await time.boundingBox())!.width).toBeLessThanOrEqual((await head.boundingBox())!.x);
    const card = board.getByRole("group", { name: "토요 파이썬 수업" });
    await expect(card.getByText("Young", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);

    await board.getByRole("button", { name: "토요일 13:00 LAB 1 수업 추가" }).click();
    const editor = page.getByRole("form", { name: "학기 수업 추가" });
    await expect(editor.getByLabel("반 이름")).toBeFocused();
    await expect(editor.getByLabel("강의실")).toHaveValue("LAB 1");
    await expect(editor.getByLabel("담당 강사")).toHaveValue("");
    await editor.getByLabel("담당 강사").selectOption({ label: "Young" });
    await editor.getByLabel("반 이름").fill("토요 오후 파이썬");
    await editor.getByLabel("반 이름").press("Enter");
    await expect(page.getByText("토요 오후 파이썬 수업을 추가했습니다.")).toBeVisible();
    expect(mock.getScheduleMutations()).toContainEqual(expect.objectContaining({
      path: "/api/v1/academic/classes",
      body: expect.objectContaining({ dayOfWeek: "SATURDAY", startTime: "13:00", instructorId: 2, room: "LAB 1", name: "토요 오후 파이썬" }),
    }));

    if (viewport.width === 390) await page.getByRole("button", { name: "학기·보기 설정" }).click();
    await page.getByRole("button", { name: "강사별", exact: true }).click();
    await expect(page.getByRole("region", { name: "토요일 강사별 시간표" })).toBeVisible();
    await expect(page).toHaveURL(/columns=instructor/);
  });
}

test("시간표는 강사별을 앞에 두고 마지막 열 기준을 기억한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "학기·보기 설정" }).click();
  const tabs = page.getByRole("button", { name: /^(강사별|강의실별)$/ });
  await expect(tabs).toHaveText(["강사별", "강의실별"]);
  await expect(tabs.first()).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  const board = page.getByRole("region", { name: /별 시간표/ });
  await expect(board.getByRole("group", { name: "토요 파이썬 수업" })).toBeVisible();
  expect(await board.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole("button", { name: "학기·보기 설정" }).click();
  await page.getByRole("button", { name: "전체 표 보기" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "학기·보기 설정" }).click();
  await page.getByRole("button", { name: "수업 목록 보기" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(page.getByRole("button", { name: "전체 표 보기" })).toBeHidden();
  expect(await board.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await tabs.last().click();
  await page.reload();
  await expect(tabs.last()).toHaveAttribute("aria-pressed", "true");
  await expect(tabs.first()).toHaveText("강사별");
});
