import { expect, expectDialogFitsViewport, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("강사는 출결 화면에서 미도착 학생을 stable ID로 변경하고 문자 실패를 별도로 확인한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("link", { name: "출결", exact: true }).click();
  await expect(page.getByRole("button", { name: "태블릿 모드 열기", exact: true })).toBeEnabled();

  const status = page.getByRole("group", { name: "샘플학생01 출결 상태" });
  await expect(status.getByRole("button", { name: "미도착" })).toHaveAttribute("aria-pressed", "true");
  await status.getByRole("button", { name: "출석" }).click();

  await expect(page.getByText("샘플학생01 출결은 저장했습니다. 출석 문자 발송은 확인이 필요합니다.")).toBeVisible();
  await expect(status.getByRole("button", { name: "출석" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-status="발송 실패"]')).toBeVisible();
  expect(mock.getAttendanceMutations()).toEqual([{ enrollmentId: "46008", sessionId: "46009", status: "PRESENT" }]);

  await page.reload();
  await expect(page.getByRole("group", { name: "샘플학생01 출결 상태" }).getByRole("button", { name: "출석" })).toHaveAttribute("aria-pressed", "true");
});

test("강사는 로비 태블릿에서 번호 뒤 4자리와 보호자 선택으로 출석하고 개인정보를 초기화한다", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/"); await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "메뉴 열기", exact: true }).click();
  await page.getByRole("link", { name: "출결", exact: true }).click();
  await page.getByRole("button", { name: "태블릿 모드 열기", exact: true }).click();

  await expect(page).toHaveURL(/\/kiosk$/);
  await expect(page.getByRole("complementary", { name: "주 메뉴" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "보호자 전화번호 뒤 4자리를 입력해 주세요" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/kiosk$/);
  await expect(page.getByRole("complementary", { name: "주 메뉴" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  for (const digit of "5678") await page.getByRole("button", { name: digit, exact: true }).click();
  await expect(page.getByLabel("보호자 전화번호 뒤 4자리")).toHaveValue("5678");
  await page.getByRole("button", { name: "출석 확인", exact: true }).click();
  await expect(page.getByRole("heading", { name: "보호자를 선택해 주세요" })).toBeVisible();
  await expect(page.getByRole("button", { name: "김보호 보호자" })).toBeVisible();
  await expect(page.getByRole("button", { name: "아버지", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "김보호 보호자" }).click();
  await page.getByRole("button", { name: /샘\*생01.*Python C1/ }).click();
  await expect(page.getByText("샘*생01 학생, 등원 확인됐어요.", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "다음 학생", exact: true }).click();
  await expect(page.getByLabel("보호자 전화번호 뒤 4자리")).toHaveValue("");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "태블릿 모드 종료", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
});

test("번호 뒤 4자리에 보호자가 한 명이면 성함 선택 없이 수업으로 이동한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { singleKioskGuardian: true });
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("link", { name: "출결", exact: true }).click();
  await page.getByRole("button", { name: "태블릿 모드 열기", exact: true }).click();

  for (const digit of "5678") await page.getByRole("button", { name: digit, exact: true }).click();
  await page.getByRole("button", { name: "출석 확인", exact: true }).click();

  await expect(page.getByRole("heading", { name: "오늘 수업을 확인했어요" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "보호자를 선택해 주세요" })).toHaveCount(0);
});

test("학생 계정은 태블릿 모드 직접 URL을 사용할 수 없다", async ({ page }) => {
  await page.goto("/kiosk");
  await loginAs(page, "샘플학생01");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "내 수업" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "보호자 전화번호 뒤 4자리를 입력해 주세요" })).toHaveCount(0);
});

test("이전 날짜 mutation 재조회가 새로 선택한 날짜 화면을 덮어쓰지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { delayedAttendanceDate: "2026-08-22", attendanceRefetchDelayMs: 300 });
  await page.goto("/attendance");
  await loginAs(page, "Young 강사");

  const dateInput = page.getByLabel("출결 날짜");
  await dateInput.fill("2026-08-22");
  const status = page.getByRole("group", { name: "샘플학생01 출결 상태" });
  await expect(status.getByRole("button", { name: "미도착" })).toHaveAttribute("aria-pressed", "true");
  await status.getByRole("button", { name: "출석" }).click();
  await expect.poll(() => mock.getAttendanceRequestCount("2026-08-22")).toBe(2);

  await dateInput.fill("2026-08-15");
  await expect(page.getByText("날짜 B 학생", { exact: true })).toBeVisible();
  await expect.poll(() => mock.getAttendanceCompletionCount("2026-08-22")).toBe(2);
  await expect(page.getByText("날짜 B 학생", { exact: true })).toBeVisible();
  await expect(page.getByText("샘플학생01", { exact: true })).toHaveCount(0);
});

test("강사 홈 수업 명단에서 태블릿 미등록 학생을 직접 출석 처리하고 중복 저장을 막는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { attendanceMutationDelayMs: 200 });
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "수업 관리", exact: true }).first().click();

  const dialog = page.getByRole("dialog", { name: "Python C1 수업 관리" });
  await expectDialogFitsViewport(page, dialog);
  await expect(dialog.getByRole("button", { name: "미도착", exact: true })).toHaveAttribute("aria-pressed", "true");
  const present = dialog.getByRole("button", { name: "출석", exact: true });
  await present.click();
  await expect(present).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "출석", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(mock.getAttendanceMutations()).toEqual([{ enrollmentId: "46008", sessionId: "46009", status: "PRESENT" }]);
});

test("강사 홈의 수업 메모는 enrollment와 session ID로 저장하고 다시 조회한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "수업 관리", exact: true }).first().click();
  let dialog = page.getByRole("dialog", { name: "Python C1 수업 관리" });
  await expect(dialog).toBeVisible();
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "GET" && new URL(response.url()).pathname.endsWith("/class-student-notes")),
    dialog.getByRole("tab", { name: "학생 메모" }).click(),
  ]);
  await dialog.getByRole("button", { name: "메모", exact: true }).click();
  await dialog.getByPlaceholder("수업 중 관찰한 내용이나 다음 시간에 이어갈 내용을 남기세요.").fill("반복문 이해가 좋아졌습니다.");
  await dialog.getByRole("button", { name: "저장", exact: true }).click();
  await expect.poll(() => mock.getClassStudentNoteMutations()).toEqual([{ enrollmentId: 46008, classSessionId: 46009, body: "반복문 이해가 좋아졌습니다." }]);
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await page.getByRole("button", { name: "수업 관리", exact: true }).first().click();
  dialog = page.getByRole("dialog", { name: "Python C1 수업 관리" });
  await expect(dialog).toBeVisible();
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "GET" && new URL(response.url()).pathname.endsWith("/class-student-notes")),
    dialog.getByRole("tab", { name: "학생 메모" }).click(),
  ]);
  await expect(dialog.getByText("반복문 이해가 좋아졌습니다.", { exact: true })).toBeVisible();
});

test("출결 변경 403에서는 성공 안내를 표시하지 않고 서버 상태를 유지한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { attendanceMutationStatus: 403 });
  await page.goto("/attendance");
  await loginAs(page, "Young 강사");

  const status = page.getByRole("group", { name: "샘플학생01 출결 상태" });
  await status.getByRole("button", { name: "출석" }).click();
  await expect(page.getByRole("alert").first()).toContainText("권한");
  await expect(page.getByText(/출결.*저장했습니다/)).toHaveCount(0);
  await expect(status.getByRole("button", { name: "미도착" })).toHaveAttribute("aria-pressed", "true");
});

test("출결 변경 네트워크 오류에서는 성공 안내를 표시하지 않고 다시 변경할 수 있다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { attendanceMutationNetworkError: true });
  await page.goto("/attendance");
  await loginAs(page, "Young 강사");

  const status = page.getByRole("group", { name: "샘플학생01 출결 상태" });
  await status.getByRole("button", { name: "지각" }).click();
  await expect(page.getByRole("alert").first()).toContainText("연결하지 못했어요.");
  await expect(page.getByText(/출결.*저장했습니다/)).toHaveCount(0);
  await expect(status.getByRole("button", { name: "미도착" })).toHaveAttribute("aria-pressed", "true");
  await expect(status.getByRole("button", { name: "지각" })).toBeEnabled();
});

test("관리자는 출결 화면에서 수업 전체나 미도착 학생을 골라 한 번에 출결을 바꾼다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page);
  const students = [
    { enrollmentId: 7001, sessionId: 9001, name: "일괄학생A", course: "Python C1", time: "10:00:00", status: "NOT_ARRIVED" },
    { enrollmentId: 7002, sessionId: 9001, name: "일괄학생B", course: "Python C1", time: "10:00:00", status: "NOT_ARRIVED" },
    { enrollmentId: 7003, sessionId: 9001, name: "일괄학생C", course: "Python C1", time: "10:00:00", status: "PRESENT" },
    { enrollmentId: 7004, sessionId: 9002, name: "일괄학생D", course: "Scratch B1", time: "13:00:00", status: "NOT_ARRIVED" },
  ];
  const batches: Array<{ status: string; items: Array<{ enrollmentId: number; sessionId: number }> }> = [];
  let failNextBatch = false;
  await page.route("**/api/v1/attendance/today**", (route) => {
    const date = new URL(route.request().url()).searchParams.get("date") ?? "2026-08-22";
    const count = (status: string) => students.filter((student) => student.status === status).length;
    return route.fulfill({ json: {
      date,
      items: students.map((student) => ({
        version: student.status === "NOT_ARRIVED" ? 0 : 1, inputSource: student.status === "NOT_ARRIVED" ? null : "OPERATOR",
        attendanceId: student.status === "NOT_ARRIVED" ? null : student.enrollmentId + 100,
        enrollmentId: student.enrollmentId, sessionId: student.sessionId, studentId: student.enrollmentId - 7000,
        studentName: student.name, grade: "초5", courseId: student.sessionId, courseName: student.course,
        instructorId: 2, instructorName: "Young", scheduledAt: student.time,
        checkedAt: student.status === "NOT_ARRIVED" ? null : "2026-08-22T01:01:00Z", status: student.status,
        guardianRelationship: "MOTHER", guardianName: "김보호", guardianPhone: "010-****-5678", smsStatus: "NOT_SENT",
      })),
      summary: { totalCount: students.length, checkedCount: count("PRESENT") + count("LATE"), lateCount: count("LATE"), notArrivedCount: count("NOT_ARRIVED"), absentCount: count("ABSENT"), smsAttentionCount: 0 },
      page: 0, size: 100, totalElements: students.length, totalPages: 1,
    } });
  });
  await page.route("**/api/v1/attendance/batch", (route) => {
    const body = route.request().postDataJSON() as (typeof batches)[number];
    batches.push(body);
    if (failNextBatch) { failNextBatch = false; return route.fulfill({ status: 403, json: { message: "출결 변경 권한이 없습니다." } }); }
    const items = body.items.map(({ enrollmentId, sessionId }) => {
      students.find((student) => student.enrollmentId === enrollmentId)!.status = body.status;
      return { id: enrollmentId + 100, enrollmentId, classSessionId: sessionId, status: body.status, checkedAt: "2026-08-22T01:01:00Z", modifiedByAccountId: 1, modifiedByName: "관리자", version: 1, inputSource: "OPERATOR" };
    });
    return route.fulfill({ json: { items, changedCount: items.length, unchangedCount: 0 } });
  });
  await page.goto("/attendance");
  await loginAs(page, "관리자");

  const table = page.getByRole("table", { name: "오늘 수업 출결" });
  const bulk = page.getByRole("region", { name: "선택한 학생 출결 변경" });
  const pressed = (student: string, status: string) => table.getByRole("group", { name: `${student} 출결 상태` }).getByRole("button", { name: status, exact: true });
  await expect(table.getByRole("rowgroup", { name: "10:00 Python C1" })).toContainText("출석 1/3명 · 미도착 2명");
  await expect(bulk).toHaveCount(0);

  await table.getByLabel("10:00 Python C1 학생 모두 선택").check();
  await expect(bulk).toContainText("선택한 3명을");
  await bulk.getByRole("button", { name: "출석", exact: true }).click();
  await expect(page.getByText("2명을 출석으로 저장했습니다. 이미 출석인 1명은 그대로 두었습니다.")).toBeVisible();
  expect(batches).toEqual([{ status: "PRESENT", items: [{ enrollmentId: 7001, sessionId: 9001, expectedVersion: 0 }, { enrollmentId: 7002, sessionId: 9001, expectedVersion: 0 }] }]);
  await expect(pressed("일괄학생B", "출석")).toHaveAttribute("aria-pressed", "true");
  await expect(bulk).toHaveCount(0);

  await table.getByRole("button", { name: "미도착 1명 선택", exact: true }).click();
  await expect(table.getByLabel("일괄학생D 선택")).toBeChecked();
  await bulk.getByRole("button", { name: "결석", exact: true }).click();
  const confirmDialog = page.getByRole("dialog", { name: "1명을 결석으로 바꿀까요?" });
  await expect(confirmDialog).toContainText("보강 관리에 보강할 건이 만들어집니다.");
  await confirmDialog.getByRole("button", { name: "결석으로 바꾸기", exact: true }).click();
  await expect(pressed("일괄학생D", "결석")).toHaveAttribute("aria-pressed", "true");
  expect(batches.at(-1)).toEqual({ status: "ABSENT", items: [{ enrollmentId: 7004, sessionId: 9002, expectedVersion: 0 }] });

  failNextBatch = true;
  await table.getByLabel("일괄학생A 선택").check();
  await table.getByLabel("일괄학생B 선택").check();
  await bulk.getByRole("button", { name: "지각", exact: true }).click();
  await expect(page.getByRole("alert").first()).toContainText("권한");
  await expect(page.getByText(/지각으로 저장했습니다/)).toHaveCount(0);
  await expect(pressed("일괄학생A", "출석")).toHaveAttribute("aria-pressed", "true");
  await expect(table.getByLabel("일괄학생A 선택")).toBeChecked();
  await expect(table.getByLabel("일괄학생B 선택")).toBeChecked();
  await expect(bulk).toContainText("선택한 2명을");
  await bulk.getByRole("button", { name: "지각", exact: true }).click();
  await expect(page.getByText("2명을 지각으로 저장했습니다.")).toBeVisible();
  await expect(pressed("일괄학생B", "지각")).toHaveAttribute("aria-pressed", "true");

  await table.getByLabel("일괄학생D 선택").check();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(bulk.getByRole("button", { name: "출석", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
