import type { Page } from "@playwright/test";
import { expect, expectDialogFitsViewport, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

async function exceptionsMock(page: Page, className = "토요 파이썬") {
  await installAuthMock(page, { capabilities: ["SCHEDULE_EDIT"] });
  const slot = { dayOfWeek: "SATURDAY", startsAt: "10:00:00", endsAt: "12:00:00", room: "LAB 1", version: 3 };
  const base = { classId: 46007, className, courseId: 71, courseName: "Python C1", instructorId: 2, instructorName: "Young", startsAt: "10:00:00", endsAt: "12:00:00", room: "LAB 1", sessionType: "REGULAR", status: "SCHEDULED", version: 0, classSlot: slot, roster: [{ studentId: 4, studentName: "샘플학생01", grade: "초5" }] };
  let items = [{ ...base, sessionId: 46009, date: "2026-08-22" }, { ...base, sessionId: 46010, date: "2026-08-29" }, { ...base, sessionId: 46013, date: "2026-09-05" }];
  const writes: { method: string; path: string; body: Record<string, unknown> }[] = [];
  let fail = "";
  await page.route("**/api/v1/academic/schedule?**", (route) => route.fulfill({ json: { items, page: 0, size: 100, totalElements: items.length, totalPages: 1 } }));
  await page.route("**/api/v1/academic/classes/46007/**", async (route, request) => {
    if (request.method() === "GET") return route.fallback();
    const path = new URL(request.url()).pathname;
    const body = request.postDataJSON() as Record<string, unknown>;
    writes.push({ method: request.method(), path, body });
    if (fail) return route.fulfill({ status: 409, json: { code: fail, message: "conflict" } });
    if (path.endsWith("/makeup-sessions")) items.push({ ...base, sessionId: 46020, date: String(body.date), startsAt: `${body.startsAt}:00`, endsAt: `${body.endsAt}:00`, room: String(body.room), sessionType: "MAKEUP" });
    else if (path.endsWith("/schedule-from")) items = items.map((item) => item.date >= String(body.effectiveFrom) ? { ...item, startsAt: `${body.startTime}:00`, room: String(body.room) } : item);
    else {
      const id = Number(path.match(/sessions\/(\d+)/)?.[1]);
      items = items.map((item) => item.sessionId !== id ? item : { ...item, version: item.version + 1, ...(path.endsWith("/cancellation") ? { status: request.method() === "POST" ? "CANCELLED" : "SCHEDULED" } : { startsAt: `${body.startsAt}:00`, endsAt: `${body.endsAt}:00`, room: String(body.roomOverride) }) });
    }
    return route.fulfill({ status: path.endsWith("/makeup-sessions") ? 201 : 200, json: {} });
  });
  return { writes, items: () => items, fail: (code: string) => { fail = code; } };
}

async function openPanel(page: Page) {
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await page.getByRole("group", { name: "토요 파이썬 수업", exact: true }).getByRole("button").filter({ hasText: "토요 파이썬" }).click();
  const panel = page.getByRole("complementary", { name: "학기 수업 패널" });
  await expect(panel.getByRole("button", { name: "시간·강의실 변경" })).toBeVisible();
  return panel;
}

test("같은 반에서도 퇴원 전 회차는 보존하고 퇴원일 이후 회차의 인원과 이름을 갱신한다", async ({ page }) => {
  const mock = await exceptionsMock(page);
  const guest = { studentId: 5, studentName: "회차학생", grade: "초5", sessionOnly: true };
  for (const session of mock.items()) {
    if (session.date === "2026-08-29") session.roster = [...session.roster, guest];
    if (session.date >= "2026-09-01") session.roster = [];
  }
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  const card = page.getByRole("group", { name: "토요 파이썬 수업", exact: true });
  await expect(card).toContainText("샘플학생01");
  await expect(card).toContainText("회차학생");
  await expect(card).toContainText("2명");
  await card.getByRole("button").filter({ hasText: "토요 파이썬" }).click();
  const panel = page.getByRole("complementary", { name: "학기 수업 패널" });
  await expect(panel).toContainText("회차학생");
  await expect(panel.getByLabel("대상 회차")).toHaveValue("46010");
  await panel.getByLabel("대상 회차").selectOption("46013");
  await expect(panel).toContainText("수강생 0명");
  await expect(panel).not.toContainText("회차학생");
  await page.clock.setFixedTime(new Date("2026-09-01T01:30:00Z"));
  await page.reload();
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await expect(card).toContainText("0명");
  await expect(card).not.toContainText("샘플학생01");
});

test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date("2026-08-29T01:30:00Z")); });

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 회차 편집 정렬과 적용 범위`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const mock = await exceptionsMock(page);
    const panel = await openPanel(page);
    await panel.getByRole("button", { name: "시간·강의실 변경" }).click();
    await panel.getByLabel("시작 시간", { exact: true }).fill("11:00");
    await panel.getByLabel("종료 시간", { exact: true }).fill("13:00");
    await panel.getByLabel("강의실", { exact: true }).fill("LAB 2");
    const start = (await panel.getByLabel("시작 시간", { exact: true }).boundingBox())!;
    const end = (await panel.getByLabel("종료 시간", { exact: true }).boundingBox())!;
    expect(Math.abs(start.y - end.y)).toBeLessThanOrEqual(1);
    expect(start.height).toBeGreaterThanOrEqual(viewport.width === 1280 ? 40 : 44);
    expect(Math.abs(start.height - end.height)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await panel.getByRole("group", { name: "적용 범위", exact: true }).scrollIntoViewIfNeeded();
    if (process.env.CAPTURE_REVIEW) await page.screenshot({ path: `docs/reviews/595-session-exceptions/${viewport.width}.png` });
    await panel.getByRole("button", { name: "변경 저장", exact: true }).click();
    await expect(panel.getByRole("button", { name: "변경 저장", exact: true })).toHaveCount(0);
    expect(mock.writes[0]).toMatchObject({ method: "PUT", path: "/api/v1/academic/classes/46007/sessions/46010", body: { date: "2026-08-29", version: 0, classVersion: 3, startsAt: "11:00", endsAt: "13:00", roomOverride: "LAB 2" } });
    await expect(panel).toContainText("LAB 2");
    await expect(panel).toContainText("11:00–13:00");
    expect(mock.writes[0].body).not.toHaveProperty("kind");
    expect(mock.items()[0].startsAt).toBe("10:00:00");
    expect(mock.items()[2].startsAt).toBe("10:00:00");
    await panel.getByRole("button", { name: "시간·강의실 변경" }).click();
    await panel.getByLabel("학기 끝까지", { exact: true }).check();
    await panel.getByLabel("적용 시작일", { exact: true }).fill("2026-09-05");
    await panel.getByLabel("수업 요일", { exact: true }).selectOption("SATURDAY");
    await panel.getByLabel("시작 시간", { exact: true }).fill("14:00");
    await panel.getByRole("button", { name: "변경 저장", exact: true }).click();
    await expect(panel.getByRole("button", { name: "변경 저장", exact: true })).toHaveCount(0);
    expect(mock.writes[1]).toMatchObject({ path: "/api/v1/academic/classes/46007/schedule-from", body: { effectiveFrom: "2026-09-05", dayOfWeek: "SATURDAY", startTime: "14:00", room: "LAB 2", version: 3 } });
    expect(mock.items()[0].startsAt).toBe("10:00:00");
    expect(mock.items()[1].startsAt).toBe("11:00:00");
    expect(mock.items()[2].startsAt).toBe("14:00:00");
  });
}

test("휴강·복원과 연결 보강을 저장하고 목록에서 보강 취소·복원한다", async ({ page }) => {
  const mock = await exceptionsMock(page);
  const panel = await openPanel(page);
  await panel.getByRole("button", { name: "회차 휴강", exact: true }).click();
  await panel.getByLabel("휴강 사유 (선택)").fill("시설 점검");
  await panel.getByRole("button", { name: "휴강 확인", exact: true }).click();
  await expect(panel.getByRole("button", { name: "회차 복원", exact: true })).toBeVisible();
  expect(mock.writes[0]).toMatchObject({ method: "POST", body: { version: 0, classVersion: 3, reason: "시설 점검" } });
  await panel.getByRole("button", { name: "회차 복원", exact: true }).click();
  await panel.getByRole("button", { name: "복원 확인", exact: true }).click();
  await expect(panel.getByRole("button", { name: "회차 휴강", exact: true })).toBeVisible();
  expect(mock.writes[1]).toMatchObject({ method: "DELETE", body: { version: 1, classVersion: 3 } });
  await panel.getByRole("button", { name: "보강 추가", exact: true }).click();
  await panel.getByLabel("보강 날짜").fill("2026-08-30");
  await panel.getByLabel("보강 사유", { exact: true }).fill("반 전체 보충 수업");
  await panel.getByRole("button", { name: "보강 등록", exact: true }).click();
  await expect(panel.getByRole("button", { name: "보강 등록", exact: true })).toHaveCount(0);
  expect(mock.writes[2]).toMatchObject({ method: "POST", body: { date: "2026-08-30", reason: "반 전체 보충 수업", originalSessionId: 46010, classVersion: 3 } });
  await panel.getByRole("button", { name: "닫기", exact: true }).click();
  await page.getByRole("button", { name: "보강·휴강", exact: true }).click();
  await page.getByRole("button", { name: /8\/30.*토요 파이썬 보강/ }).click();
  const dialog = page.getByRole("dialog", { name: "수업 회차 상세" });
  await dialog.getByRole("button", { name: "보강 취소", exact: true }).click();
  await dialog.getByRole("button", { name: "휴강 확인", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "회차 복원", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "회차 복원", exact: true }).click();
  await dialog.getByRole("button", { name: "복원 확인", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "보강 취소", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "닫기", exact: true }).last().click();
  await page.reload();
  await page.getByRole("button", { name: "보강·휴강", exact: true }).click();
  await expect(page.getByRole("button", { name: /8\/30.*토요 파이썬 보강/ })).toBeVisible();
});

test("409 사유를 안내하고 입력을 유지한 채 재시도한다", async ({ page }) => {
  const mock = await exceptionsMock(page);
  const panel = await openPanel(page);
  await panel.getByRole("button", { name: "회차 휴강", exact: true }).click();
  await panel.getByLabel("휴강 사유 (선택)").fill("시설 점검");
  for (const [code, message] of [
    ["SESSION_ATTENDANCE_RECORDED", "출결이 기록"], ["SESSION_HAS_MAKEUP_BOOKINGS", "예약된 학생 보강"],
    ["SESSION_NOT_EDITABLE", "지난 회차나 폐강"], ["SESSION_VERSION_CONFLICT", "다른 사용자가 회차"],
    ["ACADEMIC_CLASS_VERSION_CONFLICT", "다른 사용자가 반"], ["SCHEDULE_EFFECTIVE_FROM_INVALID", "적용 시작일은"],
    ["SCHEDULE_FROM_NO_SESSIONS", "변경할 정규 회차"], ["SCHEDULE_OUTSIDE_SEMESTER", "학기 기간을 벗어"],
  ]) {
    mock.fail(code);
    await panel.getByRole("button", { name: "휴강 확인", exact: true }).click();
    await expect(panel.getByRole("alert")).toContainText(message);
    await expect(panel.getByLabel("휴강 사유 (선택)")).toHaveValue("시설 점검");
  }
  mock.fail("");
  await panel.getByRole("button", { name: "최신 시간표 불러오기" }).click();
  await panel.getByRole("button", { name: "휴강 확인", exact: true }).click();
  await expect(panel.getByRole("button", { name: "회차 복원", exact: true })).toBeVisible();
});

test("강사는 SCHEDULE_EDIT capability가 있어도 회차 편집을 제공하지 않는다", async ({ page }) => {
  const mock = await exceptionsMock(page);
  await page.goto("/schedule"); await loginAs(page, "Young 강사");
  await page.getByRole("button").filter({ hasText: "토요 파이썬" }).first().click();
  await expect(page.getByRole("complementary", { name: "학기 수업 패널" })).toBeVisible();
  await expect(page.getByRole("button", { name: /회차 휴강|보강 추가|시간·강의실 변경/ })).toHaveCount(0);
  expect(mock.writes).toHaveLength(0);
});


test("직원은 지난 회차 변경 없이 연결 없는 보강을 등록한다", async ({ page }) => {
  const mock = await exceptionsMock(page);
  await page.goto("/schedule"); await loginWithCredentials(page, "staff");
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await page.getByRole("group", { name: "토요 파이썬 수업", exact: true }).getByRole("button").filter({ hasText: "토요 파이썬" }).click();
  const panel = page.getByRole("complementary", { name: "학기 수업 패널" });
  await panel.getByLabel("대상 회차", { exact: true }).selectOption("46009");
  await expect(panel.getByRole("button", { name: "회차 휴강", exact: true })).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "시간·강의실 변경", exact: true })).toHaveCount(0);
  await panel.getByRole("button", { name: "보강 추가", exact: true }).click();
  await panel.getByLabel("보강 날짜").fill("2026-09-06");
  await panel.getByLabel("원래 회차 연결 (선택)", { exact: true }).selectOption("");
  await panel.getByLabel("보강 사유", { exact: true }).fill("추가 실습");
  await panel.getByRole("button", { name: "보강 등록", exact: true }).click();
  await expect(panel.getByRole("button", { name: "보강 등록", exact: true })).toHaveCount(0);
  expect(mock.writes[0].body).not.toHaveProperty("originalSessionId");
  await panel.getByRole("button", { name: "닫기", exact: true }).click();
  await page.getByRole("button", { name: "보강·휴강", exact: true }).click();
  await page.getByLabel("보강·휴강 조회 날짜").fill("2026-09-05");
  await expect(page.getByRole("button", { name: /9\/6.*토요 파이썬 보강/ })).toBeVisible();
});

test("강의실별 수업 드래그는 확인 후에만 남은 정규 회차를 변경한다", async ({ page }) => {
  const mock = await exceptionsMock(page);
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await page.getByRole("button", { name: "강의실별", exact: true }).click();
  const card = page.getByRole("group", { name: "토요 파이썬 수업", exact: true });
  const empty = page.getByRole("button", { name: "토요일 13:00 LAB 1 수업 추가" });
  await card.dragTo(empty);
  const dialog = page.getByRole("dialog", { name: "정규 수업 이동" });
  await expect(dialog).toContainText("13:00");
  await dialog.getByRole("button", { name: "취소" }).click();
  expect(mock.writes).toHaveLength(0);
  await card.dragTo(empty);
  await dialog.getByLabel("적용 시작일").fill("2026-09-05");
  await dialog.getByRole("button", { name: "남은 회차 이동" }).click();
  await expect(dialog).toHaveCount(0);
  expect(mock.writes).toHaveLength(1);
  expect(mock.writes[0]).toMatchObject({ path: "/api/v1/academic/classes/46007/schedule-from", body: { effectiveFrom: "2026-09-05", dayOfWeek: "SATURDAY", startTime: "13:00", room: "LAB 1", version: 3 } });
});

for (const width of [1280, 390, 320]) {
  test(`${width}px 시간표의 두 과정 도구는 높이와 정렬이 같고 과정 관리는 보드로 연결된다`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    const title = "토요 파이썬 프로젝트 심화 소프트웨어 개발 과정";
    const mock = await exceptionsMock(page, title);
    const studentName = "긴학생이름줄바꿈확인용학생";
    for (const item of mock.items()) item.roster[0].studentName = studentName;
    await page.goto("/schedule");
    await loginAs(page, "관리자");
    const card = page.getByRole("group", { name: title + " 수업", exact: true });
    await expect(card.getByText(studentName, { exact: true })).toBeVisible();
    if (width <= 390) await page.getByRole("button", { name: "학기·보기 설정" }).click();
    await page.getByRole("button", { name: "강의실별", exact: true }).click();
    if (width <= 390) await page.keyboard.press("Escape");
    const board = page.getByRole("region", { name: "토요일 강의실별 시간표" });
    expect(await board.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    const heading = card.getByText(title, { exact: true });
    await expect(heading).toBeVisible();
    const box = (await heading.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual((await card.getByText("1명", { exact: true }).boundingBox())!.x);
    expect(await card.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width <= 390) await page.getByRole("button", { name: "학기·보기 설정" }).click();
    const catalog = page.getByRole("link", { name: "과정 관리" });
    const colors = page.getByRole("button", { name: "과정 색상" });
    await expect(colors).toBeVisible();
    await expect(catalog).toHaveCSS("text-decoration-line", "none");
    if (width <= 390) await expectDialogFitsViewport(page, page.getByRole("dialog", { name: "학기·보기 설정" }));
    const first = (await catalog.boundingBox())!;
    const second = (await colors.boundingBox())!;
    expect(first.y).toBe(second.y);
    expect(first.height).toBe(second.height);
    expect(second.x + second.width).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath(`tools-${width}.png`) });
    await catalog.click();
    await expect(page).toHaveURL(/\/curriculum$/);
  });
}

test("시간표에서 과정 관리로 연결하고 개인 색상을 선택하고 해제한다", async ({ page }) => {
  await exceptionsMock(page);
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await expect(page.getByRole("link", { name: "과정 관리" })).toHaveAttribute("href", "/curriculum");
  await page.getByRole("button", { name: "과정 색상" }).click();
  const colors = page.getByRole("group", { name: "Python AI Studio 1" });
  await colors.getByRole("button", { name: "보라" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await expect(page.getByTitle("내 과정 색상")).toHaveText("Python AI Studio 1");
  await page.getByRole("button", { name: "과정 색상" }).click();
  await colors.getByRole("button", { name: "자동" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByTitle("내 과정 색상")).toHaveCount(0);
  await expect(page.getByTitle("과정 보드 색상").first()).toHaveText("Python AI Studio 1");
  const card = page.locator('[data-board-lane="python"]').first();
  await expect(card).toHaveCSS("background-color", "rgb(207, 214, 246)");
  await expect(card).toHaveCSS("border-top-color", "rgb(52, 70, 157)");
});
