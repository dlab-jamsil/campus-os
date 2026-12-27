import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

for (const user of ["관리자", "직원"] as const) test(`${user} 대시보드에서 당일 시간·반·강의실과 오늘 시간표를 바로 확인한다`, async ({ page }) => {
  await page.goto("/");
  if (user === "직원") await loginWithCredentials(page, "staff"); else await loginAs(page, user);
  const slots = page.getByRole("list", { name: "오늘 시간표" });
  const morning = slots.getByRole("listitem").filter({ hasText: "10:00–12:00" });
  await expect(morning.getByRole("listitem")).toHaveText("오전 코딩반강의실 별관");
  const afternoon = slots.getByRole("listitem").filter({ hasText: "13:00–15:00" });
  await expect(afternoon.getByRole("listitem")).toHaveText("오후 코딩반강의실 미정");
  await expect(page.getByText("오늘 수업", { exact: true })).toHaveCount(0);
  const schedule = page.getByRole("link", { name: "시간표 보기", exact: true });
  if (user === "직원") {
    await expect(schedule).toHaveCount(0);
    return;
  }
  await expect(schedule).toHaveAttribute("href", "/schedule?view=today");
  await schedule.click();
  await expect(page).toHaveURL(/\/schedule\?view=today$/);
  await expect(page.getByRole("article", { name: "오늘 회차 시간표" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("tab", { name: "오늘 수업", exact: true })).toHaveAttribute("aria-selected", "true");
});

for (const hasList of [true, false]) test(`${hasList ? "빈" : "생략된"} 수업 목록에서도 관리자는 오늘 시간표를 열 수 있다`, async ({ page }) => {
  await page.route("**/api/v1/dashboard", route => route.fulfill({ json: {
    role: "ADMIN", date: "2026-08-25", classCount: 0, checkedAttendanceCount: 0, rosterCount: 0,
    notArrivedCount: 0, lateCount: 0, absentCount: 0, pendingMakeupCount: 0, unconfirmedOperationCount: 0,
    ...(hasList ? { classes: [] } : {}),
  } }));
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  await expect(page.getByRole("link", { name: "시간표 보기" })).toHaveAttribute("href", "/schedule?view=today");
  await expect(page.getByText("오늘 예정된 수업이 없습니다.")).toHaveCount(hasList ? 1 : 0);
});

test("오늘 시간표는 같은 시간대를 묶고 반 이름의 요일·시각을 숨기며 종료된 시간대를 접는다", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-25T14:10:00+09:00"));
  await page.route("**/api/v1/dashboard", route => route.fulfill({ json: {
    role: "ADMIN", date: "2026-08-25", classCount: 4, checkedAttendanceCount: 0, rosterCount: 0,
    notArrivedCount: 0, lateCount: 0, absentCount: 0, pendingMakeupCount: 0, unconfirmedOperationCount: 0,
    classes: [
      { sessionId: 1, className: "Scratch 1 · 화 10:00 · Ian", startsAt: "10:00:00", endsAt: "12:00:00", room: "6" },
      { sessionId: 2, className: "Python KOAI 1 · 화 13:00 · James", startsAt: "13:00:00", endsAt: "15:00:00", room: "3" },
      { sessionId: 3, className: "Python AI Studio · 화 13:00 · Julie", startsAt: "13:00:00", endsAt: "15:00:00", room: "M" },
      { sessionId: 4, className: "주말 특강", startsAt: "15:00:00", endsAt: "17:00:00", room: null },
    ],
  } }));
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const slots = page.getByRole("list", { name: "오늘 시간표" });
  await expect(slots.locator(":scope > li")).toHaveCount(2);
  const ongoing = slots.locator(":scope > li").first();
  await expect(ongoing).toContainText("13:00–15:00진행 중2개");
  await expect(ongoing.getByRole("listitem").first()).toHaveText("Python KOAI 1James강의실 3");
  await expect(slots.locator(":scope > li").nth(1)).toContainText("예정");
  await expect(slots.getByText("주말 특강", { exact: true })).toBeVisible();
  await expect(slots.getByText("Scratch 1", { exact: true })).toHaveCount(0);
  const toggle = page.getByRole("button", { name: "종료된 시간대 1개 · 수업 1개 보기" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(page.getByRole("button", { name: "종료된 시간대 접기" })).toHaveAttribute("aria-expanded", "true");
  await expect(slots.locator(":scope > li").first()).toContainText("10:00–12:00종료");
  await expect(slots.getByText("Scratch 1", { exact: true })).toBeVisible();
});

test("페이지 로딩은 텍스트 패널을 중복 표시하지 않고 스켈레톤 하나로 안내한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page);
  let releaseDashboard!: () => void;
  const dashboardReady = new Promise<void>(resolve => { releaseDashboard = resolve; });
  await page.route("**/api/v1/dashboard", async route => {
    await dashboardReady;
    await route.fallback();
  });
  await page.goto("/");
  await loginAs(page, "관리자");

  const loading = page.getByRole("status", { name: "운영 현황을 불러오는 중" });
  try {
    await expect(loading).toBeVisible();
    await expect(loading).toHaveCount(1);
    await expect(page.getByText("데이터를 불러오는 중입니다.", { exact: true })).toHaveCount(0);
  } finally {
    releaseDashboard();
  }
  await expect(page.getByRole("button", { name: /출결 확인/ })).toBeVisible();
  await expect(loading).toHaveCount(0);
});

for (const width of [390, 1280]) test(`${width}px 홈의 입력 영역이 공유 기록을 덮지 않는다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const panel = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "오늘 공유된 내용" }) });
  await expect.poll(() => panel.evaluate(element => {
    const message = element.querySelector("article:last-child")?.getBoundingClientRect();
    const composer = element.querySelector("fieldset")?.getBoundingClientRect();
    return Boolean(message && composer && message.height > 0 && composer.height > 0 && message.bottom <= composer.top);
  })).toBe(true);
});

test("관리자 대시보드와 사용자 알림은 API 집계를 표시하고 읽음 상태를 저장한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "관리자");
  await expect(page.getByRole("button", { name: "미도착 · 지각 1명" })).toBeVisible();
  await expect(page.getByText("서버 집계 기준", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "공지사항" })).toBeVisible();
  await expect(page.getByText("가을학기 안내", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "오늘 공유된 내용" })).toBeVisible();
  const arrivalTop = await page.getByRole("region", { name: "지금과 다음 수업" }).evaluate((region) => region.getBoundingClientRect().top);
  const scheduleTop = await page.getByRole("heading", { name: "오늘 시간표" }).evaluate((heading) => heading.closest("section")?.getBoundingClientRect().top);
  expect(arrivalTop).toBe(scheduleTop);
  await page.getByRole("button", { name: /미도착 · 지각/ }).click();
  await expect(page).toHaveURL(/\/attendance\?date=2026-08-25&status=/);
  await expect(page.getByLabel("출결 상태 필터", { exact: true })).toHaveValue("미도착·지각");
  await expect(page.getByText("1명 표시", { exact: true })).toBeVisible();
  await page.goBack();
  await page.getByRole("button", { name: /진행 중 보강/ }).click();
  await expect(page).toHaveURL(/\/attendance\?view=makeup/);
  await expect(page.getByRole("tab", { name: /보강 관리/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "진행 중 2", exact: true })).toBeVisible();
  await page.goBack();
  await page.getByRole("button", { name: "알림", exact: true }).click();
  const drawer = page.getByLabel("알림 기록");
  await expect(drawer.getByText("운영 기록 확인")).toBeVisible();
  await drawer.getByRole("button", { name: "읽음으로 표시" }).click();
  await expect(drawer.getByText("읽음", { exact: true })).toBeVisible();
  await drawer.getByRole("button", { name: "미확인", exact: true }).click();
  await expect(drawer.getByText("표시할 알림이 없습니다.")).toBeVisible();
});

test("관리자는 공지를 등록하고 모든 역할은 대시보드에서 공지를 확인한다", async ({ page }) => {
  await page.goto("/"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "공지 등록", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "공지 등록" });
  await dialog.getByLabel("제목").fill("휴강일 안내");
  await dialog.getByLabel("내용").fill("이번 주 토요일은 캠퍼스 휴강일입니다.");
  const audienceControl = dialog.getByLabel("보이는 계정");
  const expiryControl = dialog.getByLabel("게시 종료일 (선택)");
  await audienceControl.selectOption("ALL");
  await expect(dialog.getByText("비워두면 종료일 없이 계속 게시됩니다.")).toBeVisible();
  // The modal's enter transform can advance between separate boundingBox calls.
  const expiryElement = await expiryControl.elementHandle();
  expect(expiryElement).not.toBeNull();
  const [audienceBox, expiryBox] = await audienceControl.evaluate((element, expiry) => [
    element.getBoundingClientRect().toJSON(), expiry!.getBoundingClientRect().toJSON(),
  ], expiryElement);
  await expiryElement!.dispose();
  expect(Math.abs(audienceBox.y - expiryBox.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(audienceBox.height - expiryBox.height)).toBeLessThanOrEqual(1);
  const createRequest = page.waitForRequest((request) => request.url().endsWith("/announcements") && request.method() === "POST");
  await dialog.getByRole("button", { name: "공지 등록", exact: true }).click();
  await expect(page.getByText("휴강일 안내", { exact: true })).toBeVisible();
  expect((await createRequest).postDataJSON()).toMatchObject({ expiresAt: null });

  await page.getByRole("button", { name: /캠퍼스 관리자/ }).last().click();
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await loginAs(page, "샘플학생01");
  await expect(page.getByText("가을학기 안내", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "공지 등록", exact: true })).toHaveCount(0);
});

test("상담 화면은 동명이인을 leadId로 구분하고 메모·연락·상태를 서버에 저장한다", async ({ page }) => {
  await page.goto("/"); await loginAs(page, "관리자");
  await page.getByRole("link", { name: "상담 관리", exact: true }).click();
  await expect(page.getByRole("button", { name: /상담학생/ }).filter({ hasText: "상담학생" })).toHaveCount(2);
  await page.getByRole("button", { name: "상담 수정", exact: true }).click();
  await page.getByLabel("상담 메모 입력").fill("체험 시간을 확정했습니다.");
  await page.getByRole("button", { name: "메모 저장" }).click();
  await expect(page.locator("span").filter({ hasText: "체험 시간을 확정했습니다." })).toBeVisible();
  const row = page.locator(".selected-row[aria-current=true]");
  await expect(row).toContainText("아직 안 함");
  await expect(page.getByLabel("상세 상담 상태").locator('[value="FOLLOW_UP"]')).toBeDisabled();
  await page.getByLabel("연락 목적").selectOption("TRIAL_GUIDE");
  await page.getByLabel("연락 방법").selectOption("SMS");
  await page.getByLabel("연락한 날짜").fill("2025-12-23");
  const save = page.getByRole("button", { name: "연락 기록 저장" });
  const post = page.waitForRequest(request => request.url().endsWith("/consultation-leads/31/contacts"));
  await save.click();
  expect((await post).postDataJSON()).toMatchObject({ purpose: "TRIAL_GUIDE", type: "SMS", occurredAt: "2025-12-22T15:00:00.000Z" });
  await expect(row).toContainText("12/23 문자");
  await expect(row).toContainText("아직 안 함");
  await page.getByLabel("연락 목적").selectOption("FOLLOW_UP");
  await page.getByLabel("연락 방법").selectOption("PHONE");
  await page.getByLabel("연락한 날짜").fill("2025-12-24");
  await save.click();
  await expect(row).toContainText("12/24 전화");
  await expect(row).toContainText("12/23 문자");
  await expect(row).not.toContainText("아직 안 함");
  await page.getByLabel("상세 상담 상태").selectOption("ON_HOLD");
  await page.getByRole("tab", { name: "보류 1" }).click();
  await page.locator(".selected-row").click();
  await page.getByRole("button", { name: "상담 수정", exact: true }).click();
  const conversion = page.getByRole("combobox", { name: "학생 전환 수업" });
  await conversion.fill("토요 파이썬");
  await page.getByRole("option", { name: /토요 파이썬/ }).click();
  await expect(conversion).toHaveValue(/토요 파이썬/);
  await page.getByRole("button", { name: "정식 학생으로 전환" }).click();
  await page.getByRole("tab", { name: "등록 전환 1" }).click();
  await page.locator(".selected-row").click();
  await page.getByRole("button", { name: "상담 수정", exact: true }).click();
  await expect(page.getByRole("button", { name: "전환 완료" })).toBeDisabled();
});

test("관리자는 목록에서 새 상담 등록 모달을 열고 최초 문의를 저장한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/counseling"); await loginAs(page, "관리자");
  await expect(page.getByText("상담 파이프라인", { exact: true })).toHaveCount(0);
  await expect(page.getByText("수업 적합도 높음", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "새 상담 등록", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "새 상담 등록" });
  await expect(dialog.getByLabel("학생 이름")).toBeFocused();
  await dialog.getByLabel("학생 이름").fill("신규학생");
  await dialog.getByLabel("보호자 연락처").fill("010-0000-9999");
  await expect(dialog.getByLabel("수업 적합도")).toHaveCount(0);
  await expect(dialog.getByLabel("문의 경로")).toHaveValue("네이버");
  await dialog.getByLabel("보호자 이름").fill("신규보호자");
  await dialog.getByLabel("코딩 경험").fill("스크래치");
  await dialog.getByRole("button", { name: "상담 등록", exact: true }).click();
  await expect(page.getByText("새 상담을 등록했습니다.")).toBeVisible();
  await expect(page.getByRole("button", { name: /신규학생/ }).filter({ hasText: "신규학생" })).toBeVisible();
  expect(mock.getCounselingMutations()).toEqual([expect.objectContaining({ studentName: "신규학생", guardianPhone: "010-0000-9999", fit: null, guardianName: "신규보호자", codingExperience: "스크래치", source: "네이버" })]);
});

test("상담 version 충돌은 성공으로 표시하지 않고 서버 상세를 다시 조회한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { counselingConflictOnce: true });
  await page.goto("/"); await loginAs(page, "관리자"); await page.getByRole("link", { name: "상담 관리", exact: true }).click();
  await page.getByRole("button", { name: "상담 수정", exact: true }).click();
  await page.getByLabel("상세 상담 상태").selectOption("ON_HOLD");
  await expect(page.getByLabel("상세 상담 상태")).toHaveValue("FOLLOW_UP");
  await expect(page.getByTestId("counseling-detail").getByRole("alert").filter({ hasText: "내용이 바뀌었거나 이미 처리된 작업이에요." })).toBeVisible();
});

test("상담 메모 저장 충돌로 상태 필터를 벗어나도 초안을 다시 저장할 수 있다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { counselingConflictOnce: "note" });
  await page.goto("/counseling"); await loginAs(page, "관리자");
  await page.getByLabel("상담 검색").fill("Python");
  await page.getByRole("tab", { name: /^진행 중 / }).click();
  await page.getByRole("button", { name: "상담 수정" }).click();
  const memo = page.getByLabel("상담 메모 입력");
  await memo.fill("다시 저장할 메모");
  const save = page.getByRole("button", { name: "메모 저장" });
  await save.click();
  await expect(page.getByLabel("상세 상담 상태")).toHaveValue("ON_HOLD");
  await expect(page.getByLabel("상담 검색")).toHaveValue("Python");
  await expect(page.locator(".selected-row[aria-current=true]")).toContainText("보류");
  await expect(memo).toHaveValue("다시 저장할 메모");
  await save.click();
  await expect(page.locator("span").filter({ hasText: "다시 저장할 메모" })).toBeVisible();
});

test("상담 상태 변경에서 닫기를 선택하면 변경을 저장하고 필터 밖 상세를 닫는다", async ({ page }) => {
  await page.goto("/counseling"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: /^진행 중 / }).click();
  await page.getByRole("button", { name: "상담 수정" }).click();
  await page.getByLabel("상담 메모 입력").fill("버릴 메모");
  await page.getByLabel("상세 상담 상태").selectOption("ON_HOLD");
  await page.getByRole("dialog").getByRole("button", { name: "닫기", exact: true }).click();
  await expect(page.getByTestId("counseling-detail")).toHaveCount(0);
  await page.getByRole("tab", { name: "보류 1" }).click();
  await page.locator(".selected-row").click();
  await page.getByRole("button", { name: "상담 수정" }).click();
  await expect(page.getByLabel("상세 상담 상태")).toHaveValue("ON_HOLD");
  await expect(page.getByLabel("상담 메모 입력")).toHaveValue("");
});

test("상담 검색과 상태 변경으로 선택을 벗어나기 전에 초안을 확인한다", async ({ page }) => {
  await page.goto("/counseling"); await loginAs(page, "관리자");
  const detail = page.getByTestId("counseling-detail");
  await detail.getByRole("button", { name: "상담 수정" }).click();
  await page.getByLabel("상담 메모 입력").fill("초안");
  const search = page.getByLabel("상담 검색");
  await search.fill("없는 학생");
  const dialog = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
  await expect(dialog).toContainText("닫으면 입력한 내용이 사라져요.");
  await dialog.getByRole("button", { name: "계속 작성" }).click();
  await expect(search).toHaveValue("");
  await expect(page.getByLabel("상담 메모 입력")).toHaveValue("초안");
  await page.getByRole("tab", { name: /^진행 중 / }).click();
  await page.getByLabel("상세 상담 상태").selectOption("ON_HOLD");
  await dialog.getByRole("button", { name: "계속 작성" }).click();
  await expect(page.getByLabel("상세 상담 상태")).toHaveValue("FOLLOW_UP");
  await expect(page.getByLabel("상담 메모 입력")).toHaveValue("초안");
  await page.getByRole("tab", { name: "종료" }).click();
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(detail).toHaveCount(0);
  await page.getByRole("button", { name: "필터 초기화" }).click();
  await expect(detail).toHaveCount(0);
  await page.locator(".selected-row").first().click();
  await expect(detail).toBeVisible();
  await search.fill("없는 학생");
  await expect(detail).toHaveCount(0);
});

test("상담 검색과 상태 필터는 결과가 없을 때 복구 가능한 빈 상태를 표시한다", async ({ page }) => {
  await page.goto("/counseling"); await loginAs(page, "관리자");
  await page.getByLabel("상담 검색").fill("없는 학생");
  await expect(page.getByText("조건에 맞는 상담이 없습니다.")).toBeVisible();
  await page.getByRole("button", { name: "필터 초기화" }).click();
  await expect(page.getByRole("button", { name: /상담학생/ }).filter({ hasText: "상담학생" })).toHaveCount(2);

  await page.getByLabel("상담 상태", { exact: true }).getByRole("tab", { name: "종료" }).click();
  await expect(page.getByText("조건에 맞는 상담이 없습니다.")).toBeVisible();
});

async function mockCounselingList(page: import("@playwright/test").Page, statuses: string[]) {
  const base = { grade: "초5", guardianName: null, guardianRelationship: "FATHER", maskedPhone: "010-****-1234", interestedCourseId: 71, interestedCourseName: "Python C1", preferredSchedule: "토요일 오전", source: "검색", fit: "HIGH", recommendedCourseId: 71, recommendedCourseName: "Python C1", recommendationNote: null, assigneeAccountId: 2, assigneeName: "Young", nextContactAt: "2026-08-26T01:00:00Z", convertedStudentId: null, version: 1, updatedAt: "2026-08-25T01:00:00Z" };

  const items = statuses.map((status, index) => ({ ...base,
    createdAt: "2026-08-24T17:00:00Z", trialClassAt: "2026-08-29T01:00:00Z",
    lastTrialGuideContact: index % 2 ? null : { type: "SMS", occurredAt: "2026-08-26T01:00:00Z" },
    lastFollowUpContact: null, leadId: 60 + index, studentName: statuses.length > 10 ? `상담학생 ${index + 1}` : `단계학생${status}`, status }));
  await page.route("**/api/v1/consultation-leads?*", route => route.fulfill({ json: { items, page: 0, size: 100, totalElements: items.length, totalPages: 1, statusCounts: {} } }));
  await page.route(/\/api\/v1\/consultation-leads\/\d+$/, route => route.fulfill({ json: { lead: items.find(item => route.request().url().endsWith(`/${item.leadId}`)), notes: [], contacts: [] } }));
}

test("상담 탭은 진행 중인 세 상태를 먼저 보여 주고 방향키로 다른 상태로 이동한다", async ({ page }) => {
  await mockCounselingList(page, ["CLOSED", "NEW", "FOLLOW_UP", "TRIAL_SCHEDULED", "ON_HOLD", "CONVERTED"]);
  await page.goto("/counseling"); await loginAs(page, "관리자");
  const active = page.getByRole("tab", { name: "진행 중 3", selected: true });
  await expect(active).toBeVisible();
  const list = page.getByRole("region", { name: "상담 목록" });
  await expect(list.locator("[data-status]")).toHaveText(["신규 문의", "후속 연락", "체험 예정"]);
  await expect(list.locator(".selected-row[aria-current=true]")).toContainText("8/25");
  await active.focus();
  for (const name of ["등록 전환", "보류", "종료"]) {
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: name + " 1", selected: true })).toBeFocused();
    await expect(list.locator("[data-status]")).toHaveText([name]);
  }
});

test("상담 보드는 6개 상태를 4개 업무 열로 묶고 종료 건은 보드 아래 접힌 영역으로 분리한다", async ({ page }) => {
  await mockCounselingList(page, ["NEW", "FOLLOW_UP", "TRIAL_SCHEDULED", "ON_HOLD", "CLOSED"]);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/counseling"); await loginAs(page, "관리자");

  await page.getByRole("button", { name: "칸반 보기" }).click();
  const lanes = page.getByTestId("counseling-page").locator("[data-lane]");
  await expect(lanes).toHaveCount(4);
  await expect(lanes.locator("h3")).toHaveText(["신규 문의", "체험 예정", "등록 전환", "보류"]);
  const inquiry = page.getByRole("region", { name: /신규 문의/ });
  await expect(inquiry).toContainText("신규 문의·후속 연락");
  await expect(inquiry.getByRole("button", { name: /단계학생FOLLOW_UP/ })).toContainText("후속 연락");
  await expect(inquiry.getByRole("button", { name: /단계학생NEW/ })).toContainText("아버지");
  await expect(page.getByRole("region", { name: /보류/ }).getByRole("button", { name: /단계학생ON_HOLD/ })).toBeVisible();
  await expect(page.getByRole("region", { name: /보류/ }).locator("[data-status]")).toHaveCount(1);
  // 종료 건은 업무 열 밖, 보드 아래에 접혀 있다.
  const closedToggle = page.getByRole("button", { name: "종료 1건" });
  await expect(closedToggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("button", { name: /단계학생CLOSED/ })).toHaveCount(0);
  await expect(page.getByRole("region", { name: /체험 예정/ }).locator("[data-status]")).toHaveCount(1);
  const emptyLane = lanes.getByText("등록 전환한 상담이 없습니다.");
  await expect(emptyLane).toBeVisible();
  await expect(page.getByTestId("counseling-detail")).toBeVisible();
  expect(await emptyLane.evaluate(element => {
    const range = document.createRange();
    const text = element.firstChild!;
    return Array.from(text.textContent!.matchAll(/\S+/g)).every(match => {
      range.setStart(text, match.index);
      range.setEnd(text, match.index + match[0].length);
      return range.getClientRects().length === 1;
    });
  })).toBe(true);
  if (process.env.CAPTURE_COUNSELING) await page.screenshot({ path: `${process.env.CAPTURE_COUNSELING}-1280-board.png` });

  // 4열은 같은 줄에서 상단을 맞추고 목록 패널을 넘지 않는다.
  const boxes = await lanes.evaluateAll(elements => elements.map(element => element.getBoundingClientRect().toJSON() as DOMRect));
  for (const box of boxes) expect(Math.abs(box.y - boxes[0].y)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const boardBox = await page.getByTestId("counseling-page").locator("[data-lane]").last().boundingBox();
  const toggleBox = await closedToggle.boundingBox();
  expect(toggleBox!.y).toBeGreaterThan(boardBox!.y + boardBox!.height);

  await closedToggle.click();
  await expect(closedToggle).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("region", { name: "종료한 상담" }).getByRole("button", { name: /단계학생CLOSED/ }).click();
  await page.getByRole("button", { name: "상담 수정", exact: true }).click();
  await expect(page.getByLabel("상세 상담 상태")).toHaveValue("CLOSED");
  await expect(page.getByLabel("상세 상담 상태").locator("option")).toHaveCount(5);

  await page.getByLabel("상담 상태", { exact: true }).getByRole("tab", { name: "보류 1" }).click();
  await expect(lanes).toHaveCount(1);
  await expect(page.getByRole("button", { name: /종료 \d+건/ })).toHaveCount(0);
});

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
]) {
  test(`${viewport.width}px 상담 목록과 상세는 화면 밖으로 넘치지 않는다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockCounselingList(page, Array(24).fill("FOLLOW_UP"));
    await page.goto("/counseling"); await loginAs(page, "관리자");

    const counselingPage = page.getByTestId("counseling-page");
    const listPanel = counselingPage.locator(":scope > article").first();
    const detail = page.getByTestId("counseling-detail");
    const row = listPanel.locator(".selected-row").last();
    await expect(row).toBeVisible();
    const listBox = await listPanel.boundingBox();
    expect(await listPanel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    if (process.env.CAPTURE_COUNSELING) await page.screenshot({ path: `${process.env.CAPTURE_COUNSELING}-${viewport.width}-list.png` });
    if (viewport.width <= 900) await row.scrollIntoViewIfNeeded();
    const top = (await row.boundingBox())!.y;
    if (viewport.width <= 900) {
      await expect(detail).toBeHidden();
      await row.click();
      await expect(listPanel).toBeHidden();
      await expect(page.getByRole("button", { name: "상담 목록" })).toBeFocused();
    }
    await expect(detail).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await detail.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const edit = detail.getByRole("button", { name: "상담 수정" });
    const more = detail.getByRole("button", { name: "상담 더보기" });
    const a = (await edit.boundingBox())!;
    const b = (await more.boundingBox())!;
    expect(a.y).toBe(b.y);
    expect(a.height).toBe(b.height);
    expect(a.height).toBeGreaterThanOrEqual(viewport.width <= 900 ? 44 : 40);
    if (process.env.CAPTURE_COUNSELING) await page.screenshot({ path: `${process.env.CAPTURE_COUNSELING}-${viewport.width}-detail.png` });
    await more.click();
    await expect(detail.getByRole("button", { name: /삭제/ })).toBeVisible();
    if (viewport.width === 1280) expect(a.x).toBeGreaterThan(listBox!.x + listBox!.width);
    else {
      await edit.click();
      await page.getByLabel("상담 메모 입력").fill("초안");
      await page.getByRole("button", { name: "상담 목록" }).click();
      await expect(page.getByRole("button", { name: "계속 작성" })).toBeFocused();
      await page.getByRole("button", { name: "이동하기", exact: true }).click();
      await expect(row).toBeFocused();
      expect(Math.abs((await row.boundingBox())!.y - top)).toBeLessThanOrEqual(1);
    }
  });
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`공지 응답이 지연돼도 ${viewport.width}px 홈 지표를 표시하고 공지만 재시도한다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let fail = true;
    let dashboardRequests = 0;
    let notificationRequests = 0;
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (path === "/api/v1/dashboard") dashboardRequests++;
      if (path === "/api/v1/notifications") notificationRequests++;
    });
    await page.route("**/api/v1/announcements", async route => {
      if (!fail) return route.fallback();
      await gate;
      await route.fulfill({ status: 503, json: { message: "잠시 후 다시 시도해 주세요." } });
    });
    await page.goto("/");
    await loginAs(page, "관리자");
    try {
      await expect(page.getByRole("button", { name: /출결 확인/ })).toBeVisible();
      await expect(page.getByText("공지를 불러오는 중입니다.", { exact: true })).toBeVisible();
      await expect(page.getByText("현재 확인할 공지가 없습니다.", { exact: true })).toHaveCount(0);
    } finally { release(); }
    const retry = page.getByRole("alert").filter({ hasText: "공지를 불러오지 못했습니다." }).getByRole("button");
    await expect(retry).toBeVisible();
    const panel = retry.locator("xpath=ancestor::article[1]");
    const bounds = await panel.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width + 1);
    const before = [dashboardRequests, notificationRequests];
    fail = false;
    await retry.focus();
    await page.screenshot({ animations: "disabled", path: test.info().outputPath("announcement-retry.png") });
    await retry.press("Enter");
    await expect(page.getByText("가을학기 안내", { exact: true })).toBeVisible();
    expect([dashboardRequests, notificationRequests]).toEqual(before);
  });
}

test("홈 지표 조회에 실패해도 공지를 표시하고 지표만 다시 불러온다", async ({ page }) => {
  let fail = true;
  let announcementRequests = 0;
  await page.route("**/api/v1/dashboard", route => fail
    ? route.fulfill({ status: 503, json: { message: "홈 지표를 불러오지 못했습니다." } })
    : route.fallback());
  page.on("request", request => { if (new URL(request.url()).pathname === "/api/v1/announcements") announcementRequests++; });
  await page.goto("/");
  await loginAs(page, "관리자");
  await expect(page.getByText("가을학기 안내", { exact: true })).toBeVisible();
  const before = announcementRequests;
  fail = false;
  await page.getByRole("alert").getByRole("button", { name: "다시 불러오기" }).click();
  await expect(page.getByRole("button", { name: /출결 확인/ })).toBeVisible();
  expect(announcementRequests).toBe(before);
});

test("강사는 공지 제목에서 전문을 읽고 관리 버튼은 보지 않는다", async ({ page }) => {
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: /가을학기 안내/ }).click();
  const dialog = page.getByRole("dialog", { name: "가을학기 안내" });
  await expect(dialog.getByText("토요일 수업은 10시에 시작합니다.")).toBeVisible();
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(page.getByRole("button", { name: /가을학기 안내 (편집|삭제)|공지 등록/ })).toHaveCount(0);
});

test("관리자는 공지 편집에서만 삭제를 시작하고 변경한 제목을 저장한다", async ({ page }) => {
  await page.route("**/api/v1/announcements/901", route => {
    expect(route.request().method()).toBe("PUT");
    return route.fulfill({ json: { ...route.request().postDataJSON(), id: 901, publishedAt: "2026-08-25T01:00:00Z", authorAccountId: 1, authorName: "캠퍼스 관리자" } });
  });
  await page.goto("/dashboard"); await loginAs(page, "관리자");
  await expect(page.getByRole("button", { name: "가을학기 안내 삭제" })).toHaveCount(0);
  await page.getByRole("button", { name: "가을학기 안내 편집" }).click();
  const dialog = page.getByRole("dialog", { name: "공지 편집" });
  await dialog.getByRole("button", { name: "가을학기 안내 삭제" }).click();
  await page.getByRole("dialog", { name: "가을학기 안내 삭제" }).getByRole("button", { name: "취소" }).click();
  await dialog.getByLabel("제목").fill("변경된 학기 안내");
  await dialog.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("변경된 학기 안내", { exact: true })).toBeVisible();
  await expect(page.getByText("가을학기 안내", { exact: true })).toHaveCount(0);
});

test("모바일 공지 목록은 최초 게시 후 7일 미만인 글에만 NEW를 표시한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date("2026-09-01T01:00:00Z"));
  const notice = { content: "안내 내용", audience: "ALL", expiresAt: null, authorAccountId: 1, authorName: "관리자" };
  await page.route("**/api/v1/announcements", route => route.fulfill({ json: [
    { ...notice, id: 1, title: "지난 공지", pinned: true, publishedAt: "2026-08-25T01:00:00Z" },
    { ...notice, id: 2, title: "최근 공지", pinned: false, publishedAt: "2026-08-25T01:00:01Z" },
  ] }));
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  const recent = page.getByRole("button", { name: /최근 공지/ });
  await expect(recent.getByText("NEW")).toBeVisible();
  await expect(page.getByRole("button", { name: /지난 공지/ }).getByText("NEW")).toHaveCount(0);
  await expect(recent).toHaveAccessibleName(/새 공지/);
  await recent.click();
  await expect(page.getByRole("dialog", { name: "최근 공지" })).toBeVisible();
});

test("관리자는 태블릿 공지 이미지를 미리 보고 제거하거나 저장할 수 있다", async ({ page }) => {
  await page.goto("/"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "공지 등록", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "공지 등록" });
  await dialog.getByLabel("제목").fill("토요일 휴강");
  await dialog.getByLabel("내용").fill("이번 주 토요일은 쉬어요.");
  await dialog.getByLabel("태블릿에 표시").check();
  const submit = dialog.getByRole("button", { name: "공지 등록", exact: true });
  await expect(submit).toBeDisabled();
  await dialog.getByLabel("게시 종료일").fill("2098-12-31");
  const file = { name: "notice.png", mimeType: "image/png", buffer: await page.screenshot() };
  const upload = dialog.locator('input[type="file"]');
  await upload.setInputFiles(file);
  await expect(dialog.locator("img")).toBeVisible();
  for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await dialog.locator("img").scrollIntoViewIfNeeded();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(dialog.locator("img")).toBeInViewport();
  }
  await dialog.getByText("이미지 제거").click();
  await expect(dialog.locator("img")).toHaveCount(0);
  await upload.setInputFiles(file);
  await expect(dialog.locator("img")).toBeVisible();
  const request = page.waitForRequest(req => req.url().endsWith("/announcements") && req.method() === "POST");
  await submit.click();
  const data = (await request).postDataJSON();
  expect(data.kiosk.image).toMatch(/^data:image\/jpeg;base64,/);
  expect(data.kiosk.image.length).toBeLessThanOrEqual(160000);
  await expect(dialog).toHaveCount(0);
});
