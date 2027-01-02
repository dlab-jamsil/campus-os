import { checkStableSearch } from "./support/stable-search";
import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";
import { installLifecycleMock, lifecyclePeriod, lifecycleSnapshot } from "./support/student-lifecycle-fixture";

test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date("2026-12-02T00:00:00Z")); });

test("목록 필터와 상태 변경을 분리하고 미래 휴원과 예약 취소를 저장한다", async ({ page }) => {
  const mock = await installLifecycleMock(page);
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByLabel("학년 필터").selectOption("초등");
  await page.getByLabel("학생 상태 필터").selectOption("ACTIVE");
  expect(mock.requests).toHaveLength(0);
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await expect(page.getByRole("table", { name: "학생 목록", exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "기본정보", exact: true }).click();
  await page.getByRole("button", { name: "기본정보 수정", exact: true }).click();
  await expect(page.getByLabel("상태", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "편집 취소", exact: true }).click();
  await page.getByRole("tab", { name: "수업·기록", exact: true }).click();
  await page.getByRole("button", { name: "상태 변경", exact: true }).click();
  await page.getByRole("button", { name: "휴원 등록", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "샘플학생01 학생 휴원 등록" });
  await dialog.getByLabel("쉬는 첫 수업일").fill("2026-12-05");
  await dialog.getByLabel("복귀 예정일").fill("2026-12-19");
  await dialog.getByLabel("사유 (선택)").fill("가족 여행");
  await dialog.getByRole("button", { name: "휴원 등록", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(mock.requests[0]).toMatchObject({ action: "pauses", body: { studentVersion: 4, startDate: "2026-12-05", returnDate: "2026-12-19", holdSeat: true, reason: "가족 여행" } });
  await expect(page.getByLabel("재원 상태와 이력")).toContainText("복귀 예정 2026-12-19");
  await page.reload();
  await expect(page.getByLabel("재원 상태와 이력")).toContainText("예약");
  await page.getByRole("button", { name: "예약 취소", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "예약 취소", exact: true }).click();
  await expect(page.getByLabel("재원 상태와 이력")).toContainText("예약 취소");
  expect(mock.requests[1].body).toMatchObject({ periodId: 70, version: 1 });
});

test("응답 유실은 입력을 유지하고 같은 요청 키로 재시도한다", async ({ page }) => {
  const mock = await installLifecycleMock(page, lifecycleSnapshot(), "network");
  await page.goto("/students?student=4"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "상태 변경", exact: true }).click();
  await page.getByRole("button", { name: "휴원 등록", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("쉬는 첫 수업일").fill("2026-12-05");
  await dialog.getByRole("button", { name: "휴원 등록", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("처리 결과를 확인하지 못했습니다");
  await expect(dialog.getByLabel("쉬는 첫 수업일")).toHaveValue("2026-12-05");
  await dialog.getByRole("button", { name: "같은 요청 다시 확인" }).click();
  await expect(dialog).toBeHidden();
  expect(mock.requests[0]).toEqual(mock.requests[1]);
});

test("퇴원일 기본값은 오늘이며 바로 퇴원 처리한다", async ({ page }) => {
  const mock = await installLifecycleMock(page);
  await page.goto("/students?student=4"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "상태 변경", exact: true }).click();
  await page.getByRole("button", { name: "퇴원 처리", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("퇴원일")).toHaveValue("2026-12-02");
  await dialog.getByRole("button", { name: "퇴원 처리", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(mock.requests[0]).toMatchObject({ action: "withdrawals", body: { lastClassDate: "2026-12-01" } });
  await expect(page.getByRole("button", { name: "재등록", exact: true })).toBeVisible();
});

test("버전 충돌 후 최신 상태를 읽고 입력을 보존한 채 다시 처리한다", async ({ page }) => {
  const mock = await installLifecycleMock(page, lifecycleSnapshot(), "conflict");
  await page.goto("/students?student=4"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "상태 변경", exact: true }).click();
  await page.getByRole("button", { name: "퇴원 처리", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("퇴원일").fill("2026-12-05");
  await expect(dialog).toContainText("출결, 피드백, 작품과 수강 이력은 남습니다");
  await dialog.getByRole("button", { name: "퇴원 예약", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("최신 상태");
  await dialog.getByRole("button", { name: "최신 상태 확인" }).click();
  await expect(dialog.getByLabel("퇴원일")).toHaveValue("2026-12-05");
  await dialog.getByRole("button", { name: "퇴원 예약", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(mock.requests[1].body).toMatchObject({ studentVersion: 5, lastClassDate: "2026-12-04" });
});

test("자동 복귀가 막힌 휴원은 사유와 반 선택을 제공한다", async ({ page }) => {
  const mock = await installLifecycleMock(page, { ...lifecycleSnapshot(), status: "PAUSED", periods: [{ ...lifecyclePeriod, state: "BLOCKED", failureCode: "CLASS_CANCELLED" }] });
  await page.goto("/students?student=4"); await loginAs(page, "관리자");
  await expect(page.getByLabel("재원 상태와 이력")).toContainText("기존 반이 폐강");
  await expect(page.locator('.status-badge[data-status="복귀 확인 필요"]')).toHaveAttribute("data-tone", "action");
  await page.getByRole("button", { name: "복귀 처리", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("토요 파이썬 복귀할 반").selectOption("46007");
  await dialog.getByRole("button", { name: "복귀 처리", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(mock.requests[0].body).toMatchObject({ periodId: 70, version: 1, transfers: [{ enrollmentId: 51, targetClassId: 46007 }] });
});

for (const role of ["강사", "직원"] as const) test(`${role}는 상태 변경 권한 없이 읽기만 가능하다`, async ({ page }) => {
  await installAuthMock(page, { capabilities: ["STUDENT_RECORDS"] });
  await installLifecycleMock(page);
  await page.goto("/students?student=4"); await loginWithCredentials(page, role === "강사" ? "young" : "staff");
  await expect(page.getByLabel("재원 상태와 이력")).toBeVisible();
  await expect(page.getByRole("button", { name: "휴원 등록", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "퇴원 처리", exact: true })).toHaveCount(0);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) test(`학생 읽기와 휴원 입력은 ${viewport.width}px에서 넘치지 않는다`, async ({ page }) => {
  await page.setViewportSize(viewport); await installLifecycleMock(page);
  await page.goto("/students"); await loginAs(page, "관리자");
  await expect(page.getByRole("button", { name: "학생 등록", exact: true })).toHaveCSS("background-color", "rgb(20, 24, 31)");
  await expect(page.locator(".button-brand")).toHaveCount(0);
  const search = await page.getByLabel("학생 검색").boundingBox();
  const grade = await page.getByLabel("학년 필터").boundingBox();
  const status = await page.getByLabel("학생 상태 필터").boundingBox();
  expect(Math.abs(grade!.y - status!.y)).toBeLessThan(2);
  expect(grade!.height).toBe(status!.height);
  expect(search!.height).toBeGreaterThanOrEqual(40);
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).focus(); await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "샘플학생01", exact: true })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "상태 변경", exact: true }).click();
  await page.getByRole("button", { name: "휴원 등록", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "휴원 등록", exact: true })).toHaveCSS("background-color", "rgb(20, 24, 31)");
  if (viewport.width >= 600) {
    const start = await dialog.getByLabel("쉬는 첫 수업일").boundingBox();
    const end = await dialog.getByLabel("복귀 예정일").boundingBox();
    expect(start!.y).toBe(end!.y); expect(start!.height).toBe(end!.height);
  }
  await dialog.getByLabel("사유 (선택)").fill("긴 한국어 사유가 여러 줄로 표시되어도 날짜와 버튼이 겹치지 않습니다. ".repeat(4));
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "작성 중인 내용이 있어요" }).getByRole("button", { name: "닫기" }).click();
  await expect(page.getByRole("button", { name: "휴원 등록", exact: true })).toBeFocused();
});

test("중간 합류 회차와 수강 기간의 자리 유지 경고를 확인하고 첫 수업일을 저장한다", async ({ page }) => {
  const mock = await installAuthMock(page);
  await page.route("**/api/v1/academic/schedule?*", (route) => {
    const items = ["2026-11-28", "2026-12-05", "2026-12-12", "2026-12-19"].map((date, i) => ({ sessionId: 46009 + i, classId: 46007, className: "토요 파이썬", courseId: 71, courseName: "Python C1", instructorId: 2, instructorName: "Young", date, startsAt: "10:00:00", endsAt: "12:00:00", room: "LAB 1", sessionType: "REGULAR", status: "SCHEDULED", version: 0, classSlot: { dayOfWeek: "SATURDAY", startsAt: "10:00:00", endsAt: "12:00:00", room: "LAB 1", version: 3 }, roster: [] }));
    return route.fulfill({ json: { items, page: 0, size: 100, totalElements: items.length, totalPages: 1 } });
  });
  let range = "";
  await page.route("**/api/v1/academic/classes/46007/seat-holds?*", (route) => {
    range = new URL(route.request().url()).search;
    return route.fulfill({ json: [{ code: "SEAT_HELD", periodId: 70, studentId: 4, enrollmentId: 51, startDate: "2026-12-12", returnDate: "2026-12-19", endDate: null }] });
  });
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "학생 등록", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "학생 등록" });
  await dialog.getByLabel("학생명").fill("중간합류학생");
  await dialog.getByLabel("학년", { exact: true }).selectOption("초5");
  await dialog.getByLabel("최초 반", { exact: true }).selectOption("46007");
  await dialog.getByLabel("첫 수업 회차 선택").selectOption("2026-12-05");
  await expect(dialog).toContainText("2회차부터 합류 · 남은 정규 수업 3회");
  await expect(dialog).toContainText("수강 기간에 자리 유지 예약 1건");
  await expect.poll(() => range).toBe("?from=2026-12-05&to=2026-12-19");
  await dialog.getByLabel("대표 보호자 연락처").fill("010-0000-3333");
  await dialog.getByRole("button", { name: "등록", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(mock.getStudentMutations().find((item) => item.path === "/api/v1/students")?.body).toMatchObject({ firstClassDate: "2026-12-05", classId: 46007, status: "ACTIVE" });
});

test("상태 조회 실패는 다시 읽을 수 있으며 저장 버튼으로 위장하지 않는다", async ({ page }) => {
  let failed = true;
  await page.route("**/api/v1/students/4/lifecycle", (route) => failed ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: lifecycleSnapshot() }));
  await page.goto("/students?student=4"); await loginAs(page, "관리자");
  const panel = page.getByLabel("재원 상태와 이력");
  await expect(panel.getByRole("alert")).toContainText("불러오지 못했습니다");
  await expect(panel.getByRole("button", { name: "휴원 등록" })).toHaveCount(0);
  failed = false;
  await panel.getByRole("button", { name: "상태 새로고침" }).click();
  await panel.getByRole("button", { name: "상태 변경" }).click();
  await panel.getByRole("button", { name: "휴원 등록", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("복귀 예정일").fill("2026-12-01");
  await expect(dialog.getByRole("button", { name: "휴원 등록", exact: true })).toBeDisabled();
});

for (const status of ["TEMPORARY", "WAITING"] as const) test(`${status}의 정식 등록과 재원 전환은 별도 확인 후 실행한다`, async ({ page }) => {
  let currentStatus: string = status;
  const writes: Record<string, unknown>[] = [];
  await page.route("**/api/v1/students/4", (route) => {
    if (route.request().method() === "PUT") { const body = route.request().postDataJSON(); writes.push(body); currentStatus = "ACTIVE"; return route.fulfill({ json: {} }); }
    return route.fulfill({ json: { studentId: 4, name: "샘플학생01", birthDate: null, schoolName: null, grade: "초5", phone: null, email: null, address: null, memo: null, status: currentStatus, guardians: [], activeEnrollments: [], progressSummaries: [], tabCounts: { attendance: 0, feedback: 0, operations: 0 } } });
  });
  await page.goto("/students?student=4"); await loginAs(page, "관리자");
  const label = status === "TEMPORARY" ? "정식 등록" : "재원 전환";
  await page.getByRole("button", { name: label, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: `샘플학생01 학생 ${label}` });
  await expect(dialog).toBeVisible(); expect(writes).toHaveLength(0);
  await dialog.getByRole("button", { name: label, exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(writes[0].status).toBe("ACTIVE");
  expect(writes[0].confirmRegistration).toBe(status === "TEMPORARY" ? true : undefined);
});

test("퇴원 이력을 다시 읽고 재등록해도 종료된 수강과 기존 피드백을 보존한다", async ({ page }) => {
  const ended = { ...lifecyclePeriod.enrollments[0], status: "WITHDRAWN", effectiveTo: "2026-12-01" };
  const snapshot = { ...lifecycleSnapshot(), status: "WITHDRAWN", enrollments: [ended], periods: [{ ...lifecyclePeriod, kind: "WITHDRAWAL", state: "ACTIVE", startDate: "2026-12-01", returnDate: null, holdSeat: false, enrollments: [ended] }], history: [{ id: 91, periodId: 70, action: "WITHDRAWN", effectiveDate: "2026-12-01", actorAccountId: 1, failureCode: null, occurredAt: "2026-12-01T00:00:00Z" }] };
  const mock = await installLifecycleMock(page, snapshot);
  await page.goto("/students?student=4"); await loginAs(page, "관리자");
  await page.reload();
  const panel = page.getByLabel("재원 상태와 이력");
  await panel.getByText("상태 이력 1건 · 수강 이력 1건").click();
  await expect(panel).toContainText("수강 종료");
  await expect(panel).toContainText("2026-12-01 전까지");
  await page.getByRole("tab", { name: "보호자 연락", exact: true }).click();
  await expect(page.getByLabel("지난 피드백 문자")).not.toBeEmpty();
  await page.getByRole("tab", { name: "수업·기록", exact: true }).click();
  await panel.getByRole("button", { name: "재등록", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("종료된 수강은 되살리지 않으므로");
  await dialog.getByRole("button", { name: "재등록", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(mock.requests[0].body).toMatchObject({ periodId: 70, returnDate: "2026-12-02", transfers: [] });
  await panel.getByText("상태 이력 1건 · 수강 이력 1건").click();
  await expect(panel).toContainText("수강 종료");
});

test("기본정보 저장은 편집 중 서버가 변경한 재원 상태를 보내거나 되돌리지 않는다", async ({ page }) => {
  let status = "ACTIVE";
  let detailReads = 0;
  const writes: Record<string, unknown>[] = [];
  await page.route("**/api/v1/students/4", (route) => {
    if (route.request().method() === "PUT") { writes.push(route.request().postDataJSON()); return route.fulfill({ json: {} }); }
    detailReads += 1;
    return route.fulfill({ json: { studentId: 4, name: writes.length ? "수정학생" : "샘플학생01", birthDate: null, schoolName: null, grade: "초5", phone: null, email: null, address: null, memo: null, status, guardians: [], activeEnrollments: [], progressSummaries: [], tabCounts: { attendance: 0, feedback: 0, operations: 0 } } });
  });
  await page.route("**/api/v1/students/4/lifecycle", (route) => route.fulfill({ json: { ...lifecycleSnapshot(), status } }));
  await page.goto("/students?student=4"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "기본정보", exact: true }).click();
  await page.getByRole("button", { name: "기본정보 수정", exact: true }).click();
  await page.getByLabel("이름", { exact: true }).fill("수정학생");
  status = "PAUSED";
  expect(detailReads).toBe(1);
  await page.getByRole("button", { name: "변경 내용 확인", exact: true }).click();
  await page.getByRole("button", { name: "변경 사항 저장", exact: true }).click();
  await expect(page.getByRole("heading", { name: "수정학생", exact: true })).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0]).not.toHaveProperty("status");
  expect(writes[0]).not.toHaveProperty("confirmRegistration");
  expect(detailReads).toBe(2);
  await page.getByRole("tab", { name: "수업·기록", exact: true }).click();
  await expect(page.getByLabel("재원 상태와 이력")).toContainText("휴원");
});

test("휴대폰의 등록·편집 입력은 터치 크기를 유지하고 글자 확대에서도 넘치지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("button", { name: "학생 등록", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "학생 등록" });
  for (const field of await dialog.locator("input, select").all()) expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("tab", { name: "기본정보", exact: true }).click();
  await page.getByRole("button", { name: "기본정보 수정", exact: true }).click();
  expect((await page.getByLabel("이름", { exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.getByRole("button", { name: "변경 내용 확인", exact: true })).toBeVisible();
});

for (const width of [1280, 768, 390]) {
  test(`검색 중 입력창과 필터 위치 유지 · ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : 844 });
    await installLifecycleMock(page); await page.goto("/students"); await loginAs(page, "관리자");
    await page.getByRole("button", { name: "목록", exact: true }).click();
    await expect(page.getByRole("row", { name: /샘플학생01/ }).first()).toBeVisible();
    await checkStableSearch(page, "학생 검색", "학년 필터", "/students");
  });
}
