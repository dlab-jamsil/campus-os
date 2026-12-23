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

  await expect(page.getByText("샘플학생01 출결은 저장했어요. 출석 문자 발송 여부를 확인해 주세요.")).toBeVisible();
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
  const image = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 200;
    canvas.height = 320;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#5866aa";
    ctx.fillRect(0, 0, 200, 320);
    return canvas.toDataURL("image/jpeg");
  });
  const notice = { title: "다음 주 토요일 휴강", tag: "휴강", content: "다음 주 토요일에는 수업이 없어요.", completion: "다음 주는 쉬어요.", image, expiresAt: "2099-01-01T00:00:00Z" };
  await page.route("**/api/v1/announcements/kiosk", route => route.fulfill({ json: [
    notice, { ...notice, title: "작품 전시회", tag: "행사", content: "작품을 전시합니다. ".repeat(8), completion: null },
  ] }));
  await page.getByRole("button", { name: "태블릿 모드 열기", exact: true }).click();

  await expect(page).toHaveURL(/\/kiosk$/);
  await expect(page.getByRole("complementary", { name: "주 메뉴" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "보호자 전화번호 뒤 4자리를 입력해 주세요" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/kiosk$/);
  await expect(page.getByRole("complementary", { name: "주 메뉴" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const card = page.getByRole("region", { name: "태블릿 공지" });
  await expect(card.getByText(notice.title)).toBeVisible();
  await expect(card.locator("img")).toHaveJSProperty("naturalHeight", 320);
  for (const [width, height] of [[1024, 600], [1280, 720], [390, 844], [768, 1024]]) {
    await page.setViewportSize({ width, height });
    if (process.env.KIOSK_CAPTURE) await page.screenshot({ path: test.info().outputPath("notice-" + width + ".png"), animations: "disabled" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByRole("button", { name: "출석 확인", exact: true })).toBeInViewport({ ratio: 1 });
  }
  await card.getByLabel("2번째 공지").click();
  await expect(card.getByText("작품 전시회")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const copy = card.locator("p").locator("..");
  await copy.evaluate(el => { el.scrollTop = el.scrollHeight; });
  expect(await copy.evaluate(el => el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true);
  await expect(card.locator("img")).toBeInViewport();
  await page.setViewportSize({ width: 768, height: 1024 });
  for (const digit of "5678") await page.getByRole("button", { name: digit, exact: true }).click();
  await expect(page.getByLabel("전화번호 4자리 입력")).toBeVisible();
  await page.getByRole("button", { name: "출석 확인", exact: true }).click();
  await expect(page.getByRole("heading", { name: "보호자를 선택해 주세요" })).toBeVisible();
  await expect(page.getByRole("button", { name: "보호자", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "아버지", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "보호자", exact: true }).click();
  await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
  await expect(page.getByText("샘플학생01 학생, 등원 확인됐어요.", { exact: true })).toBeVisible();

  await expect(page.getByText(notice.completion)).toBeVisible();
  await page.getByRole("button", { name: "다음 학생", exact: true }).click();
  await expect(page.getByLabel("전화번호 0자리 입력")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  page.once("dialog", dialog => void dialog.accept());
  await page.getByRole("button", { name: "태블릿 모드 종료", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
});

test("번호와 관계가 같은 보호자는 임의로 선택할 수 없다", async ({ page }) => {
  await page.route("**/attendance/kiosk/lookup**", route => route.fulfill({ json: { guardians: [
    { guardianSelectionToken: "22222222-2222-4222-8222-222222222222", guardianName: null, relationship: "MOTHER" },
    { guardianSelectionToken: "33333333-3333-4333-8333-333333333333", guardianName: null, relationship: "MOTHER" },
  ] } }));
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("link", { name: "출결", exact: true }).click();
  await page.getByRole("button", { name: "태블릿 모드 열기" }).click();
  for (const digit of "5678") await page.getByRole("button", { name: digit, exact: true }).click();
  await page.getByRole("button", { name: "출석 확인" }).click();
  await expect(page.getByText(/보호자를 구분할 수 없어요/)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "5", exact: true })).toBeEnabled();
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
  const confirmDialog = page.getByRole("dialog", { name: "일괄학생D 학생을 결석으로 기록할까요?" });
  await expect(confirmDialog).toContainText("일괄학생D");
  await expect(confirmDialog).toContainText("보강 대상으로 등록됩니다.");
  await confirmDialog.getByRole("button", { name: "결석 기록", exact: true }).click();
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

test("한 번호로 형제자매의 등원과 하원을 따로 처리하고 완료된 학생은 다시 선택하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { singleKioskGuardian: true });
  const candidate = (id: number, key: number, studentName: string, action: string) => ({
    candidateToken: `${id}1111111-1111-4111-8111-111111111111`,
    studentKey: `${key}6666666-6666-4666-8666-666666666666`,
    studentName, maskedStudentName: studentName[0] + "*" + studentName[2],
    action, grade: "초5", courseName: "수업 " + id, scheduledAt: "10:00:00",
  });
  const visits: string[] = [];
  await page.route("**/kiosk/guardians/*/candidates?includeCheckout=true", route => route.fulfill({ json: [
    candidate(1,1,"김하준","CHECK_IN"), candidate(2,1,"김하준","CHECK_IN"),
    candidate(3,2,"김하윤","CHECK_OUT"), candidate(4,3,"김지우","DONE"),
  ] }));
  await page.route("**/kiosk/candidates/*/check-*", route => {
    visits.push(new URL(route.request().url()).pathname.split("/").pop()!);
    return route.fulfill({ json: { id: 46010, enrollmentId: 46008, classSessionId: 46009, status: "PRESENT", checkedAt: "2026-08-22T01:01:00Z", modifiedByName: "Young", version: 1, inputSource: "KIOSK" } });
  });
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("link", { name: "출결", exact: true }).click();
  await page.getByRole("button", { name: "태블릿 모드 열기" }).click();
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: true });
  for (const [width,height] of [[390,844],[768,1024],[1280,720],[1024,540]]) {
    await page.setViewportSize({ width, height });
    await expect(button("출석 확인")).toBeInViewport({ ratio: 1 });
    const box = await button("출석 확인").boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(60);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await button("5").click();
  await button("한 자리 지우기").click();
  await expect(button("출석 확인")).toBeDisabled();
  for (const digit of "5678") await button(digit).click();
  await button("출석 확인").click();
  await expect(button(/김지우.*하원 완료/)).toBeDisabled();
  await expect(button("다시 입력")).toBeInViewport({ ratio: 1 });
  await button(/김하준.*수업 1.*등원/).click();
  await button("형제자매 이어서 하기").click();
  await expect(page.getByText("김하준")).toHaveCount(0);
  await button(/김하윤.*하원/).click();
  await button("돌아가기").click();
  expect(visits).toEqual(["check-in"]);
  await button(/김하윤.*하원/).click();
  await button("하원하기").click();
  await expect(page.getByText("김하윤 학생, 하원 확인됐어요.")).toBeVisible();
  expect(visits).toEqual(["check-in", "check-out"]);
  await expect(button("형제자매 이어서 하기")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 7500 });
  await expect(page.getByText("김*윤")).toBeVisible();
  await expect(page.getByText("김하윤", { exact: false })).toHaveCount(0);
});

test("390px 출결은 날짜와 태블릿 버튼, 상태 필터와 인원수를 각각 한 줄에 둔다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/attendance");
  await loginAs(page, "관리자");
  await expect(page.getByText("문자 확인 필요")).toBeVisible();
  const center = async (label: string) => {
    const box = (await page.getByLabel(label, { exact: true }).boundingBox())!;
    return box.y + box.height / 2;
  };
  expect(await center("출결 날짜")).toBeCloseTo(await center("태블릿 모드 열기"), 0);
  const count = page.getByText("1명 표시", { exact: true });
  await expect(count).toBeVisible();
  const box = (await count.boundingBox())!;
  expect(await center("출결 상태 필터")).toBeCloseTo(box.y + box.height / 2, 0);
});
