import { expect, expectDialogFitsViewport, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";
import type { Page } from "@playwright/test";

async function selectionMock(page: Page, options: { hourly?: boolean; empty?: boolean; forbidden?: boolean; conflict?: boolean } = {}) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  let version = 0;
  let state = "PREPARING";
  let conflict = options.conflict;
  const items = [
    { sessionId: 901, classId: 91, className: "Python 화요일반", courseId: 46001, instructorId: 3, instructorName: "다른 강사", date: "2026-12-08", startsAt: "15:00:00", endsAt: "16:50:00", room: "2강의실", excluded: false, past: false },
    { sessionId: 902, classId: 92, className: "Python 목요일반", courseId: 46001, instructorId: 2, instructorName: "Young", date: "2026-12-10", startsAt: "17:00:00", endsAt: "18:50:00", room: "1강의실", excluded: false, past: false },
    { sessionId: 903, classId: 93, className: "Python 지난 수업", courseId: 46001, instructorId: 2, instructorName: "Young", date: "2026-12-01", startsAt: "17:00:00", endsAt: "18:50:00", room: null, excluded: false, past: true },
  ];
  const history: object[] = [];
  await page.route("**/api/v1/attendance/makeups/*/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (options.forbidden) return route.fulfill({ status: 403, json: { message: "Forbidden" } });
    if (path.endsWith("candidate-history")) return route.fulfill({ json: history });
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON(); calls.push({ path, body });
      if (conflict) { conflict = false; if (!options.hourly) version++; return route.fulfill({ status: 409, json: { message: "Conflict" } }); }
      expect(body.version).toBe(version);
      version++;
      if (path.endsWith("exclusion")) {
        const item = items.find(item => path.includes(`/${item.sessionId}/`))!;
        item.excluded = body.excluded;
        history.push({ id: history.length + 1, sessionId: item.sessionId, excluded: body.excluded, reason: body.reason, actorAccountId: 2, occurredAt: "2026-12-05T00:00:00Z" });
      }
      if (path.endsWith("share")) state = "SHARED";
      if (path.endsWith("registration") || path.endsWith("cancel")) return route.fulfill({ json: { id: 701, version, status: path.endsWith("cancel") ? "REQUESTED" : "SCHEDULED", replacementSessionId: body.replacementSessionId ?? null, scheduledAt: null, reason: body.reason } });
    }
    return route.fulfill({ json: { makeupId: 701, version, timezone: "Asia/Seoul", from: "2026-11-30", through: "2026-12-13", items: options.empty ? [] : options.hourly ? [
      { ...items[0], date: "2026-08-25", slotKey: "first", kind: "CROSS", endsAt: "16:00:00" },
      { ...items[0], date: "2026-08-25", slotKey: "last", kind: "CROSS", startsAt: "15:50:00" },
      { ...items[1], date: "2026-09-03", slotKey: "before", kind: "BEFORE", endsAt: "18:00:00", replacedDate: "2026-08-27" },
    ].slice(options.conflict && !conflict ? 1 : 0) : items, state, sharedAt: state === "SHARED" ? "2026-12-05T00:00:00Z" : null, message: state === "PREPARING" ? "학원에서 보강 시간을 정리하고 있어요" : null } });
  });
  return calls;
}

async function openCandidates(page: Page) {
  await page.goto("/attendance?view=makeup");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: /보강 일정 등록$/ }).first().click();
  return page.getByRole("dialog", { name: "보강 후보와 일정" });
}

for (const width of [1280, 768, 390]) {
  test(`${width}px 후보 제외·복구와 안내는 버전·명시적 문자 선택을 보낸다`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
    const calls = await selectionMock(page);
    const dialog = await openCandidates(page);
    await expect(dialog.getByText(/안내 전에는 학부모/)).toBeVisible();
    await expect(dialog.getByText("지난 회차", { exact: true })).toBeVisible();
    await dialog.getByLabel("제외·복구 사유", { exact: true }).fill("학교 행사와 시간이 겹침");
    await dialog.getByRole("button", { name: "Python 화요일반 2026-12-08 제외" }).click();
    await expect(dialog.getByText("안내 제외", { exact: true })).toBeVisible();
    await dialog.getByText(/제외·복구 이력/).click();
    await expect(dialog.getByText("학교 행사와 시간이 겹침", { exact: true })).toBeVisible();
    await dialog.getByLabel("제외·복구 사유", { exact: true }).fill("보호자 일정 변경");
    await dialog.getByRole("button", { name: "Python 화요일반 2026-12-08 복구" }).click();
    await expect(dialog.getByText("안내 제외", { exact: true })).toHaveCount(0);
    await dialog.getByRole("button", { name: "학부모에게 후보 안내" }).click();
    await expect(dialog.getByText("안내 완료", { exact: true })).toBeVisible();
    expect(calls.map(call => call.body)).toEqual([
      { excluded: true, reason: "학교 행사와 시간이 겹침", version: 0 },
      { excluded: false, reason: "보호자 일정 변경", version: 1 },
      { sendNotice: false, version: 2 },
    ]);
    await dialog.getByLabel("후보 안내 문자도 요청").check();
    await dialog.getByRole("button", { name: "학부모에게 후보 안내" }).click();
    await expect.poll(() => calls.length).toBe(4);
    expect(calls[3].body).toEqual({ sendNotice: true, version: 3 });
    await expectDialogFitsViewport(page, dialog);
    const layout = await dialog.locator("li").first().evaluate(element => {
      const row = element.getBoundingClientRect();
      const content = element.firstElementChild!.getBoundingClientRect();
      const button = element.lastElementChild!.getBoundingClientRect();
      return { top: Math.abs(content.top - button.top), fits: button.right <= row.right, overflow: element.scrollWidth > element.clientWidth };
    });
    expect(layout).toEqual({ top: 0, fits: true, overflow: false });
    await dialog.getByText(/제외·복구 이력/).click();
    await page.getByRole("button", { name: "안내 닫기", exact: true }).click();
    await dialog.locator(".schedule-modal-content").evaluate(element => { element.scrollTop = 0; });
    await page.screenshot({ path: testInfo.outputPath(`makeup-candidates-${width}.png`) });
  });
}

test("409는 재조회 전 저장을 잠그고 최신 버전으로 재시도한다", async ({ page }) => {
  const calls = await selectionMock(page, { conflict: true });
  const dialog = await openCandidates(page);
  await dialog.getByRole("button", { name: "학부모에게 후보 안내" }).click();
  await expect(dialog.getByRole("alert")).toContainText("최신 내용을 다시 불러온");
  await expect(dialog.getByRole("button", { name: "학부모에게 후보 안내" })).toBeDisabled();
  await dialog.getByRole("button", { name: "최신 내용 다시 불러오기" }).click();
  await dialog.getByRole("button", { name: "학부모에게 후보 안내" }).click();
  await expect(dialog.getByText("안내 완료", { exact: true })).toBeVisible();
  expect(calls[1].body.version).toBe(1);
});

test("빈 후보는 직접 등록으로 안내하고 권한 없음은 관리자 확인 경로를 준다", async ({ page }) => {
  await selectionMock(page, { empty: true });
  let dialog = await openCandidates(page);
  await expect(dialog.getByText(/선택할 후보가 없습니다/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "학부모에게 후보 안내" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await selectionMock(page, { forbidden: true });
  await page.getByRole("button", { name: /보강 일정 등록$/ }).first().click();
  dialog = page.getByRole("dialog", { name: "보강 후보와 일정" });
  await expect(dialog.getByRole("alert")).toContainText("담당 수업과 출결 권한");
});

test("미래 수업을 당겨서 직접 등록해도 원래 출결을 수정하지 않는다", async ({ page }, testInfo) => {
  const mutations: { path: string; body: unknown }[] = [];
  page.on("request", request => { if (["PUT", "POST"].includes(request.method()) && request.url().includes("/attendance/")) mutations.push({ path: new URL(request.url()).pathname, body: request.postDataJSON() }); });
  await page.route("**/api/v1/academic/schedule?**", route => {
    const date = new URL(route.request().url()).searchParams.get("from");
    return route.fulfill({ json: { items: [{ sessionId: 9001, classId: 900, className: "Python 다른 반", courseId: 46001, courseName: "Python C1", instructorId: 3, instructorName: "다른 강사", date, startsAt: "15:00:00", endsAt: "16:50:00", room: "2강의실", sessionType: "REGULAR", status: "SCHEDULED", roster: [] }], page: 0, size: 100, totalElements: 1, totalPages: 1 } });
  });
  await page.route("**/api/v1/attendance/makeups/direct", route => route.fulfill({ status: 201, json: { id: 703, version: 0, status: "SCHEDULED", replacementSessionId: 9001, scheduledAt: "2099-12-15T06:00:00Z", reason: "가족 여행" } }));
  await page.goto("/attendance?date=2099-12-19");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "미리 보강 등록" }).click();
  const dialog = page.getByRole("dialog", { name: "미리 보강 등록" });
  await dialog.getByLabel("보강 날짜", { exact: true }).fill("2099-12-15");
  await expect(dialog.getByLabel("실제 보강 회차")).toContainText("Python 다른 반");
  await dialog.getByLabel("실제 보강 회차").selectOption("9001");
  await dialog.getByLabel("등록 사유", { exact: true }).fill("가족 여행");
  await expect(dialog.getByText(/당겨서 보강 ·/)).toBeVisible();
  for (const width of [1280, 768, 390]) {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
    await expectDialogFitsViewport(page, dialog);
    await dialog.locator(".schedule-modal-content").evaluate(element => { element.scrollTop = 0; });
    await page.screenshot({ path: testInfo.outputPath(`makeup-direct-${width}.png`) });
  }
  await dialog.getByRole("button", { name: "보강 확정" }).click();
  await expect(dialog).toBeHidden();
  expect(mutations).toEqual([{ path: "/api/v1/attendance/makeups/direct", body: { studentId: 4, enrollmentId: 46008, absentSessionId: 46009, replacementSessionId: 9001, reason: "가족 여행", sendNotice: false } }]);
  await expect(page.getByRole("button", { name: "미도착", exact: true }).first()).toBeVisible();
});

test("기존 결석 보강은 실제 회차로 확정하고 예정 보강은 최신 버전으로 취소한다", async ({ page }) => {
  const calls = await selectionMock(page);
  await page.route("**/api/v1/attendance/today?**", route => route.fulfill({ json: {
    date: "2026-08-20", items: [{ attendanceId: 801, version: 0, enrollmentId: 51, sessionId: 46009, studentId: 4, studentName: "샘플학생01", grade: "초5", courseId: 46001, courseName: "Python C1", instructorId: 2, instructorName: "Young", scheduledAt: "10:00:00", checkedAt: null, status: "ABSENT", guardianRelationship: "MOTHER", guardianName: "김보호", guardianPhone: "010-****-5678", smsStatus: "NOT_SENT" }],
    summary: { totalCount: 1, checkedCount: 0, lateCount: 0, notArrivedCount: 0, absentCount: 1, smsAttentionCount: 0 }, page: 0, size: 100, totalElements: 1, totalPages: 1,
  } }));
  await page.route("**/api/v1/academic/schedule?**", route => route.fulfill({ json: {
    items: [{ sessionId: 9001, classId: 900, className: "Python 다른 반", courseId: 46001, courseName: "Python C1", instructorId: 3, instructorName: "다른 강사", date: "2026-08-20", startsAt: "15:00:00", endsAt: "16:50:00", room: "2강의실", sessionType: "REGULAR", status: "SCHEDULED", roster: [] }], page: 0, size: 100, totalElements: 1, totalPages: 1,
  } }));
  const dialog = await openCandidates(page);
  await dialog.getByRole("button", { name: "직접 등록·변경" }).click();
  await dialog.getByLabel("실제 보강 회차").selectOption("9001");
  await dialog.getByLabel("등록 사유", { exact: true }).fill("학교 행사로 다른 반 참석");
  await dialog.getByLabel("대표 보호자에게 확정 일정 문자 요청").check();
  await dialog.getByRole("button", { name: "보강 확정" }).click();
  await expect(dialog).toBeHidden();
  expect(calls[0]).toEqual({ path: "/api/v1/attendance/makeups/701/registration", body: { replacementSessionId: 9001, reason: "학교 행사로 다른 반 참석", sendNotice: true, version: 0 } });
  await page.getByRole("button", { name: /보강 수정$/ }).click();
  await dialog.getByText("확정 일정 취소", { exact: true }).click();
  await dialog.getByLabel("취소 사유", { exact: true }).fill("가족 일정 변경");
  await dialog.getByRole("button", { name: "확정 취소", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(calls[1]).toEqual({ path: "/api/v1/attendance/makeups/702/cancel", body: { reason: "가족 일정 변경", version: 1 } });
});


test("후보 이력은 목록에 없는 회차와 행위자의 내부 ID를 표시하지 않는다", async ({ page }) => {
  await selectionMock(page);
  await page.route("**/api/v1/attendance/makeups/*/candidate-history", route => route.fulfill({ json: [
    { id: 987654, sessionId: 876543, excluded: true, reason: "수업 일정 변경", actorAccountId: 765432, occurredAt: "2026-12-05T00:00:00Z" },
  ] }));
  const dialog = await openCandidates(page);
  await dialog.getByText(/제외·복구 이력/).click();
  await expect(dialog.getByText("목록에 없는 회차 · 제외", { exact: true })).toBeVisible();
  await expect(dialog.getByText("수업 일정 변경", { exact: true })).toBeVisible();
  await expect(dialog.locator("details small")).toHaveText(new Date("2026-12-05T00:00:00Z").toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }));
  await expect(dialog).not.toContainText(/987654|876543|765432|담당 계정/);
});

for (const width of [1280, 768, 390]) {
  test(width + "px 보강 후보를 시간별로 확인한 뒤 선택한 시간만 안내한다", async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
    const calls = await selectionMock(page, { hourly: true });
    const dialog = await openCandidates(page);
    await expect(dialog.getByText(/휴강 대체/)).toBeVisible();
    await expect(dialog.getByText("15:50–16:50", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "보호자에게 공개" })).toBeDisabled();
    await dialog.getByLabel(/15:00–16:00/).uncheck();
    await dialog.getByLabel(/강사·교실/).check();
    await expectDialogFitsViewport(page, dialog);
    await page.screenshot({ path: testInfo.outputPath(`hours-${width}.png`) });
    await dialog.getByRole("button", { name: "보호자에게 공개" }).click();
    await expect.poll(() => calls[0]?.body).toEqual({ slotKeys: ["last", "before"], sendNotice: false, version: 0 });
  });
}

test("하루 시간표를 확인하고 협의한 한 시간을 직접 확정한다", async ({ page }) => {
  const calls = await selectionMock(page, { hourly: true });
  const dialog = await openCandidates(page);
  await dialog.getByRole("button", { name: "시간표 보기" }).first().click();
  await expect(dialog.getByRole("button", { name: "시간표 닫기" })).toBeVisible();
  await dialog.getByLabel(/전체 선택/).uncheck();
  await expect(dialog.getByLabel(/15:50–16:50/)).not.toBeChecked();
  await dialog.getByRole("button", { name: "직접 확정" }).click();
  await dialog.getByRole("button", { name: "보호자 안내" }).click();
  await expect(dialog.getByLabel(/15:50–16:50/)).not.toBeChecked();
  await dialog.getByLabel("문자 발송 요청").check();
  await dialog.getByRole("button", { name: "직접 확정" }).click();
  await expect(dialog.getByLabel("문자 발송 요청")).not.toBeChecked();
  await dialog.getByRole("radio", { name: /15:00–16:00/ }).check();
  await dialog.getByRole("radio", { name: /15:50–16:50/ }).check();
  await expect(dialog.getByRole("radio").first()).not.toBeChecked();
  await expect(dialog.getByText(/실제 보강 시간/)).toHaveCount(0);
  await dialog.getByLabel("확정 사유").fill("학부모와 협의");
  await dialog.getByRole("button", { name: "보강 확정", exact: true }).click();
  await expect.poll(() => calls[0]?.body).toEqual({ replacementSessionId: 901, slotKey: "last", reason: "학부모와 협의", sendNotice: false, version: 0 });
});

for (const account of ["admin", "young"]) {
  test(account + " 대시보드에서 미배정 보강의 연락 요청만 열 수 있다", async ({ page }) => {
    await page.unroute("**/api/v1/**");
    await installAuthMock(page, { makeupContact: true, capabilities: ["ATTENDANCE_MANAGE"] });
    await page.goto("/dashboard");
    await loginWithCredentials(page, account);
    await page.getByRole("button", { name: /보강 연락 요청 1건.*샘플학생01/ }).click();
    const table = page.getByRole("table", { name: "보강 관리 목록" });
    await expect(table.getByText("연락 요청")).toBeVisible();
    await expect(table.getByText("이서윤")).toHaveCount(0);
    await page.getByRole("button", { name: /^진행 중 / }).click();
    await expect(page).not.toHaveURL(/makeupStatus/);
    await expect(table.getByText("이서윤")).toBeVisible();
  });
}

test("보강 버전이 같아도 시간표에서 사라진 후보를 재전송하지 않는다", async ({ page }) => {
  const calls = await selectionMock(page, { hourly: true, conflict: true });
  const dialog = await openCandidates(page);
  await dialog.getByLabel(/강사·교실/).check();
  await dialog.getByRole("button", { name: "보호자에게 공개" }).click();
  await dialog.getByRole("button", { name: "최신 내용 다시 불러오기" }).click();
  await expect(dialog.getByLabel(/15:00–16:00/)).toHaveCount(0);
  await dialog.getByLabel(/강사·교실/).check();
  await dialog.getByRole("button", { name: "보호자에게 공개" }).click();
  await expect.poll(() => calls[1]?.body.slotKeys).toEqual(["last", "before"]);
});

for (const width of [390, 768, 1024, 1280]) {
  test(`${width}px 보강 행은 학생과 작업을 함께 보여 주고 확인 후에만 종료한다`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    const loaded = page.waitForResponse(response => response.url().includes("/attendance/makeups?"));
    await page.goto("/attendance?view=makeup");
    await loginAs(page, "관리자");
    const original = (await (await loaded).json()).items[0];
    let requests = 0;
    await page.route("**/attendance/makeups/701/skip", route => {
      requests++;
      return route.fulfill({ json: { ...original, status: "SKIPPED", noticeStatus: "NOT_APPLICABLE", version: 1 } });
    });
    await expect(page.getByRole("tab", { name: "보강 관리, 일정 필요 1건" })).toBeVisible();
    const table = page.getByRole("table", { name: "보강 관리 목록" });
    const filters = page.getByRole("group", { name: "보강 상태" });
    for (const [status, count] of [["일정 필요", 1], ["예정", 1], ["완료", 0], ["전체", 2], ["진행 중", 2]] as const) {
      await filters.getByRole("button", { name: status + " " + count, exact: true }).click();
      await expect(filters.getByRole("button", { name: status + " " + count, exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(table.getByRole("rowheader")).toHaveCount(count);
    }
    await expect(table.locator('[data-tone="action"]')).toHaveCount(2);
    await expect(table.locator('[data-status="예정"]')).toHaveAttribute("data-tone", "progress");
    if (width <= 900) {
      await expect(table.getByRole("cell", { name: "결석 8/20 · 학교 행사" })).toBeVisible();
      await expect(table.getByRole("cell", { name: "보강 일정 미정 · 담당 미배정" })).toBeVisible();
      await expect(table.getByRole("cell", { name: "보강 8/27 15:00 · Young 선생님" })).toBeVisible();
    }
    if (width === 1024) {
      const student = table.getByRole("rowheader").first();
      const action = table.getByRole("button", { name: "보강 안 함" });
      const positions = async () => Promise.all([student, action].map(item => item.evaluate(el => el.getBoundingClientRect().x)));
      const before = await positions();
      const offset = await table.locator("..").evaluate(el => {
        el.scrollLeft = el.scrollWidth;
        return el.scrollLeft;
      });
      expect(offset).toBeGreaterThan(0);
      expect(await positions()).toEqual(before);
    }
    await page.screenshot({ path: testInfo.outputPath(`rows-${width}.png`) });
    for (const row of await table.getByRole("row").filter({ has: page.getByRole("rowheader") }).all()) {
      const student = row.locator("strong");
      const name = await student.textContent();
      await expect(row.getByRole("button").first()).toHaveAccessibleName(new RegExp(name + " 보강 (일정 등록|수정)"));
      for (const item of [student, ...await row.getByRole("button").all()]) {
        await expect(item).toBeInViewport({ ratio: 1 });
        const box = (await item.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        if (item !== student) expect(box.height).toBeGreaterThanOrEqual(width <= 900 ? 44 : 40);
      }
    }
    const skip = table.getByRole("button", { name: "보강 안 함" });
    await skip.click();
    const dialog = page.getByRole("dialog", { name: "샘플학생01 · Python C1 · 8월 20일 결석 보강을 진행하지 않을까요?" });
    await expect(dialog.getByRole("button", { name: "취소" })).toBeFocused();
    await page.screenshot({ animations: "disabled", path: testInfo.outputPath(`skip-${width}.png`) });
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    expect(requests).toBe(0);
    await skip.click();
    await dialog.getByRole("button", { name: "보강 안 함" }).click();
    await expect(filters.getByRole("button", { name: "진행 중 1" })).toBeVisible();
    await expect(table.getByRole("rowheader")).toHaveCount(1);
    expect(requests).toBe(1);
  });
}
