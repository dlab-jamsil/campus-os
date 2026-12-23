import { expect, test, type Page } from "@playwright/test";
import { enterParent, installParentMock } from "./support/parent-fixture";

async function setup(page: Page, timezone = "Asia/Seoul") {
  const { state: summary } = await installParentMock(page, { timezone });
  summary.scheduledMakeups = 0;
  const state = { confirmedAt: "", contactRequested: false, contactFailure: false, hourly: false, phase: "SHARED", version: 2, empty: false, selected: false, conflict: false, failure: 0, selections: [] as unknown[] };
  const candidate = { sessionId: 98765, classId: 3, courseId: 71, instructorId: 4, className: "Python C1 다른 반", instructorName: "테스트강사", date: "2026-12-08", startsAt: "15:00:00", endsAt: "16:50:00", room: "3강의실", excluded: false, past: false };
  const hourlySlots = [
    { ...candidate, sessionId: 21, date: "2026-12-10", className: "Python 목요반", instructorName: "김하늘", room: "2강의실", startsAt: "16:00:00", endsAt: "17:00:00", slotKey: "thu-first" },
    { ...candidate, sessionId: 21, date: "2026-12-10", className: "Python 목요반", instructorName: "김하늘", room: "2강의실", startsAt: "16:50:00", endsAt: "17:50:00", slotKey: "thu-last" },
    { ...candidate, className: "Python 화요 A반", instructorName: "이수현", startsAt: "15:50:00", slotKey: "last" },
    { ...candidate, className: "Python 화요 A반", instructorName: "이수현", endsAt: "16:00:00", slotKey: "first" },
    { ...candidate, sessionId: 22, className: "Python 화요 B반", instructorName: "박지우", room: "1강의실", startsAt: "18:00:00", endsAt: "19:00:00", slotKey: "evening" },
    { ...candidate, sessionId: 23, date: "2026-12-12", className: "Python 토요반", instructorName: "이수현", startsAt: "12:00:00", endsAt: "13:00:00", slotKey: "before" },
    { ...candidate, sessionId: 23, date: "2026-12-12", className: "Python 토요반", instructorName: "이수현", startsAt: "14:50:00", endsAt: "15:50:00", slotKey: "after" },
  ];
  const pageOf = (items: unknown[]) => ({ items, total: items.length, page: 0, size: 20 });
  await page.route("**/api/v1/parent/makeups*", async route => {
    if (!new URL(route.request().url()).pathname.endsWith("/makeups")) return route.fallback();
    if (state.selected && state.hourly) return route.fulfill({ json: pageOf([]) });
    return route.fulfill({ json: pageOf([{ id: 1, courseName: "Python C1", absentSessionNumber: 2, absentDate: state.hourly ? "2026-12-05" : "2026-11-28", status: state.selected ? "SCHEDULED" : "REQUESTED", scheduledAt: state.selected ? "2026-12-08T06:00:00Z" : null, completedAt: null, replacementCourseName: state.selected ? candidate.className : null }]) });
  });
  await page.route("**/api/v1/parent/makeups/1/*", async route => {
    const request = route.request();
    expect(request.headers()["x-parent-session"]).toBe("parent-test-session");
    expect(request.headers().authorization).toBeUndefined();
    if (request.url().endsWith("/contact-request")) {
      expect(request.postDataJSON()).toEqual({ version: state.version });
      if (state.contactFailure) return route.fulfill({ status: 500, json: {} });
      state.contactRequested = true;
      state.version++;
    }
    if (request.url().endsWith("/selection")) {
      state.selections.push(request.postDataJSON());
      if (state.conflict) { state.conflict = false; state.version++; return route.fulfill({ status: 409, json: { message: "Conflict" } }); }
      state.selected = true;
      summary.requestedMakeups = 0;
      summary.scheduledMakeups = 1;
      return route.fulfill({ json: { id: 1, version: ++state.version, status: "SCHEDULED", replacementSessionId: 98765, scheduledAt: state.confirmedAt || (state.hourly ? "2026-12-08T06:50:00Z" : "2026-12-08T06:00:00Z"), reason: null } });
    }
    if (state.failure) return route.fulfill({ status: state.failure, json: {} });
    return route.fulfill({ json: { makeupId: 1, contactRequested: state.contactRequested && !state.selected, version: state.version, timezone, from: state.hourly ? "2026-12-06" : "2026-11-30", through: state.hourly ? "2026-12-12" : "2026-12-13", state: state.selected ? "CLOSED" : state.phase, sharedAt: null, message: state.phase === "PREPARING" ? "학원에서 보강 시간을 정리하고 있어요" : null, items: state.empty || state.selected || state.phase !== "SHARED" ? [] : state.hourly ? hourlySlots : [candidate] } });
  });
  await page.route("**/api/v1/parent/schedule?*", route => route.fulfill({ json: pageOf([
    { key: "test:1", kind: "TEST", timeMeaning: "DUE_AT", title: "마무리 시험", startsAt: "2026-12-10T06:00:00Z", endsAt: null, room: null, status: "ASSIGNED", absentDate: null },
    ...(state.selected ? [{ key: "makeup:1", kind: "MAKEUP", timeMeaning: "START", title: candidate.className, startsAt: "2026-12-08T06:00:00Z", endsAt: "2026-12-08T07:50:00Z", room: "3강의실", status: "SCHEDULED", absentDate: state.hourly ? "2026-12-05" : "2026-11-28" }] : []),
    { key: "regular:1", kind: "REGULAR", timeMeaning: "START", title: "정규 Python 수업", startsAt: "2026-12-05T04:00:00Z", endsAt: null, room: null, status: "SCHEDULED", absentDate: null },
  ]) }));
  return state;
}
for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 시간이 맞지 않아도 홈·일정에 남고 확정 보강은 날짜순 일정에 반영된다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const state = await setup(page);
    await enterParent(page);
    await page.getByRole("link", { name: "시간 고르기" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "보강 시간 선택" })).toBeFocused();
    await page.getByRole("button", { name: "맞는 시간이 없어요" }).click();
    await expect(page.getByText("학원에서 별도로 연락드리겠습니다.")).toBeVisible();
    await expect(page.getByRole("button", { name: "보강 확정하기" })).toHaveCount(0);
    await page.getByRole("navigation").getByRole("link", { name: "홈", exact: true }).click();
    await expect(page.getByRole("link", { name: "시간 고르기" })).toBeVisible();
    expect(state.selections).toHaveLength(0);
    await page.getByRole("navigation").getByRole("link", { name: "일정", exact: true }).click();
    await page.getByRole("link", { name: "보강 시간 확인하기" }).click();
    await expect(page.getByText("학원에서 별도로 연락드리겠습니다.")).toBeVisible();
    await page.getByRole("radio", { name: /15:00–16:50/ }).check();
    await expect(page.locator("main")).not.toContainText(/Asia\/Seoul|현지 시간 기준/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const button = page.getByRole("button", { name: "보강 확정하기" });
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    await expect(page.getByText("98765", { exact: false })).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath(`fe561-pick-${viewport.width}.png`), fullPage: true });
    await button.click();
    await expect(page.getByRole("heading", { name: "보강 일정이 확정되었어요" })).toBeVisible();
    expect(state.selections).toEqual([{ sessionId: 98765, version: 3 }]);
    await page.getByRole("link", { name: "일정 확인하기", exact: true }).click();
    const events = page.locator("main section").first().getByRole("heading", { level: 3 });
    await expect(page.locator("main")).not.toContainText(/Asia\/Seoul|현지 시간 기준/);
    await expect(events).toHaveText(["정규 Python 수업", "Python C1 다른 반", "마무리 시험"]);
    await expect(page.getByRole("link", { name: "보강 시간 확인하기" })).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath(`fe561-schedule-${viewport.width}.png`), fullPage: true });
  });
}
test("안내 전 message, 안내 후 빈 후보 문의 및 재조회, 409 최신 버전 복구", async ({ page }) => {
  const state = await setup(page); state.phase = "PREPARING";
  await enterParent(page, "/parent/makeup/1");
  await expect(page.getByText("학원에서 보강 시간을 정리하고 있어요", { exact: true })).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  await page.getByRole("navigation").getByRole("link", { name: "홈", exact: true }).click();
  state.phase = "SHARED"; state.empty = true;
  await page.getByRole("link", { name: "시간 고르기" }).click();
  await expect(page.getByText(/지금 선택할 수 있는 보강 시간이 없어요/)).toBeVisible();
  state.empty = false; state.conflict = true;
  await page.getByRole("button", { name: "다시 불러오기" }).click();
  await page.getByRole("radio", { name: /15:00–16:50/ }).check(); await page.getByRole("button", { name: "보강 확정하기" }).click();
  await expect(page.getByRole("alert")).toContainText("최신 목록");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await page.getByRole("radio", { name: /15:00–16:50/ }).check(); await page.getByRole("button", { name: "보강 확정하기" }).click();
  await expect(page.getByRole("heading", { name: "보강 일정이 확정되었어요" })).toBeVisible();
  expect(state.selections).toEqual([{ sessionId: 98765, version: 2 }, { sessionId: 98765, version: 3 }]);
});
test("404 조회 실패 복구와 이미 확정된 보강 안내", async ({ page }) => {
  const state = await setup(page); state.failure = 404;
  await enterParent(page, "/parent/makeup/1");
  await expect(page.getByRole("alert")).toContainText("불러오지 못했어요");
  state.failure = 0; state.selected = true;
  await page.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(page.getByRole("status")).toContainText("이미 확정되었거나");
  await expect(page.getByRole("radio")).toHaveCount(0);
});

test("서울 외 시간대는 쉬운 시간 기준 안내만 표시한다", async ({ page }) => {
  await setup(page, "America/New_York");
  await enterParent(page, "/parent/makeup/1");
  await expect(page.getByRole("radio", { name: /15:00–16:50/ })).toBeVisible();
  await expect(page.locator("main")).toContainText("현지 시간 기준");
  await expect(page.locator("main")).not.toContainText("America/New_York");
  await page.getByRole("navigation").getByRole("link", { name: "일정", exact: true }).click();
  await expect(page.getByRole("heading", { name: "수업과 시험 일정" })).toBeVisible();
  await expect(page.locator("main")).toContainText("현지 시간 기준");
  await expect(page.locator("main")).not.toContainText("America/New_York");
});

for (const width of [1280, 768, 390]) {
  test(`${width}px 첫 안내를 미뤄도 보강 표시와 날짜순 이력이 남는다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
    const { calls } = await installParentMock(page, { showMakeupGuidance: true });
    await enterParent(page);
    const sheet = page.getByRole("dialog", { name: "보강할 시간을 확인해 주세요" });
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "나중에", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(sheet.getByRole("button", { name: "닫기", exact: true })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(sheet.getByRole("button", { name: "나중에", exact: true })).toBeFocused();
    await page.screenshot({ path: test.info().outputPath(`p-home-makeup-${width}.png`), animations: "disabled", fullPage: false });
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("link", { name: "시간 고르기" })).toBeFocused();
    await expect(page.getByRole("region", { name: "보강 필요 안내" })).toBeVisible();
    const scheduled = page.getByRole("region", { name: "보강 예정" });
    await expect(scheduled).toContainText(/2026. 12. 6.*오후 0?1:00 · 대체 Python 수업/);
    await expect(scheduled).toContainText("확정한 보강 일정 변경·취소는 학원으로 문의해 주세요.");
    await scheduled.scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath("scheduled.png") });
    expect(await page.evaluate(() => Object.entries(localStorage).find(([key]) => key.startsWith("campus-os.parent.makeup-guidance.seen:"))?.[1])).toBe('["1"]');
    await page.getByRole("navigation").getByRole("link", { name: "일정", exact: true }).click();
    const history = page.getByRole("region", { name: "지난 보강", exact: true });
    await expect(history.getByRole("listitem")).toHaveCount(2);
    await expect(history.getByRole("listitem").first()).toContainText("보강 완료");
    await expect(history.getByRole("listitem").last()).toContainText("보강 미진행");
    await page.screenshot({ path: test.info().outputPath(`p-schedule-${width}.png`), fullPage: true });
    await page.getByRole("navigation").getByRole("link", { name: "홈", exact: true }).click();
    await expect(page.getByRole("region", { name: "보강 필요 안내" })).toBeVisible();
    await expect(sheet).toHaveCount(0);
    await page.reload();
    await page.getByLabel("보호자 휴대폰 번호 끝 4자리", { exact: true }).fill("5678");
    await page.getByRole("button", { name: "확인하고 들어가기" }).click();
    await expect(page.getByRole("region", { name: "보강 필요 안내" })).toBeVisible();
    await expect(sheet).toHaveCount(0);
    expect(calls.filter(call => call.method !== "GET" && call.path.includes("makeup"))).toHaveLength(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
  test(`${width}px 인증 오류는 개인정보 없이 401·429를 구분한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
    const { state } = await installParentMock(page); state.verifyStatus = 401;
    await enterParent(page);
    await expect(page.getByRole("alert")).toContainText("입장 정보를 확인할 수 없어요");
    await expect(page.getByRole("alert")).not.toContainText(/남은|존재|테스트학생|5678/);
    await page.screenshot({ path: test.info().outputPath(`p-error-${width}.png`), fullPage: true });
    state.verifyStatus = 429;
    await page.getByRole("button", { name: "확인하고 들어가기" }).click();
    await expect(page.getByRole("alert")).toHaveText("확인 요청이 많아요. 잠시 후 다시 시도해 주세요.");
    state.verifyStatus = 200;
    await page.getByRole("button", { name: "확인하고 들어가기" }).click();
    await expect(page.getByRole("heading", { name: "출결", exact: true })).toBeVisible();
  });
}

test("저장소 접근이 차단되어도 안내를 닫고 보강을 확인할 수 있다", async ({ page }) => {
  await installParentMock(page, { showMakeupGuidance: true });
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
  });
  await enterParent(page);
  const sheet = page.getByRole("dialog", { name: "보강할 시간을 확인해 주세요" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "나중에", exact: true }).click();
  await expect(page.getByRole("region", { name: "보강 필요 안내" })).toBeVisible();
  await expect(sheet).toHaveCount(0);
});

test("서버가 다른 시각으로 확정하면 후보의 시간과 교실 대신 확정 시각을 표시한다", async ({ page }) => {
  const state = await setup(page);
  state.confirmedAt = "2026-12-08T08:30:00Z";
  await enterParent(page);
  await page.getByRole("link", { name: "시간 고르기" }).click();
  await page.getByRole("radio", { name: /15:00–16:50/ }).check();
  await page.getByRole("button", { name: "보강 확정하기" }).click();
  await expect(page.getByRole("heading", { name: "보강 일정이 확정되었어요" })).toBeVisible();
  await expect(page.locator("main")).toContainText(/오후 0?5:30/);
  await expect(page.locator("main")).not.toContainText(/15:00|16:50|3강의실|다른 반/);
});

test("필요한 보강이 없으면 첫 안내를 띄우지 않는다", async ({ page }) => {
  await installParentMock(page, { empty: true, showMakeupGuidance: true });
  await enterParent(page);
  await expect(page.getByRole("heading", { name: "출결", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "보강 필요 안내" })).toHaveCount(0);
});

test("새 요청은 다시 안내하고 다른 링크의 선호와 분리하며 조회 실패에는 자동 안내하지 않는다", async ({ page }) => {
  const { state } = await installParentMock(page, { showMakeupGuidance: true });
  state.scheduledMakeups = 0;
  let ids = [1], failed = false;
  await page.route("**/api/v1/parent/makeups?*", route => route.fulfill({ status: failed ? 500 : 200, json: failed ? {} : {
    items: ids.map(id => ({ id, courseName: "Python C1", absentSessionNumber: 1, absentDate: "2026-11-28", status: "REQUESTED", scheduledAt: null, completedAt: null, replacementCourseName: null })), total: ids.length, page: 0, size: 20,
  } }));
  const sheet = page.getByRole("dialog", { name: "보강할 시간을 확인해 주세요" });
  await enterParent(page);
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "나중에", exact: true }).click();
  await enterParent(page);
  await expect(page.getByRole("heading", { name: "보강 시간을 골라 주세요" })).toBeVisible();
  await expect(sheet).toHaveCount(0);
  ids = [1, 5];
  state.requestedMakeups = 2;
  await enterParent(page);
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "나중에", exact: true }).click();
  await expect(page.getByRole("heading", { name: "보강 시간을 골라 주세요 · 2건" })).toBeVisible();
  await page.getByRole("link", { name: "시간 고르기" }).click();
  await expect(page).toHaveURL(/\/parent\/schedule$/);
  await expect(page.getByRole("link", { name: "보강 시간 확인하기" })).toHaveCount(2);
  ids = [1];
  state.requestedMakeups = 1;
  await enterParent(page);
  await expect(page.getByRole("heading", { name: "보강 시간을 골라 주세요" })).toBeVisible();
  await expect(sheet).toHaveCount(0);
  await page.goto(`/parent#key=${"s".repeat(43)}`);
  await page.getByLabel("보호자 휴대폰 번호 끝 4자리", { exact: true }).fill("5678");
  await page.getByRole("button", { name: "확인하고 들어가기" }).click();
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "나중에", exact: true }).click();
  const preferences = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith("campus-os.parent.makeup-guidance.seen:")));
  expect(preferences).toHaveLength(2);
  expect(JSON.stringify(preferences)).not.toMatch(/테스트학생|5678|p{43}|s{43}/);
  failed = true;
  ids = [6];
  await enterParent(page);
  await expect(page.getByRole("alert")).toContainText("보강을");
  await expect(sheet).toHaveCount(0);
});

for (const width of [390, 768, 1280]) {
  test(width + "px 여러 날짜와 반의 시간을 비교하고 맞는 시간이 없으면 학원의 연락 안내를 본다", async ({ page }) => {
    const state = await setup(page);
    await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
    state.hourly = true;
    await enterParent(page);
    await expect(page.getByRole("link", { name: "시간 고르기" })).toHaveCount(1);
    await expect(page.getByRole("region", { name: "보강 기록" })).toHaveCount(0);
    const link = page.getByRole("link", { name: "시간 고르기" });
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await link.scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath("home.png") });
    await page.getByRole("link", { name: "시간 고르기" }).click();
    const options = page.getByRole("group", { name: "참여할 보강 시간" });
    await expect(options.getByRole("heading")).toHaveText([/12. 8./, /12. 10./, /12. 12./]);
    await expect(options.getByRole("radio")).toHaveCount(7);
    await expect(options.getByText("Python 화요 A반")).toHaveCount(1);
    await options.getByRole("radio", { name: /토요반 14:50–15:50/ }).check();
    await options.getByRole("button", { name: "맞는 시간이 없어요" }).click();
    await expect(page.getByRole("status")).toContainText("학원에서 별도로 연락드리겠습니다.");
    await expect(page.getByRole("button", { name: "보강 확정하기" })).toHaveCount(0);
    expect(state.selections).toHaveLength(0);
    const nav = page.getByRole("navigation");
    const contact = page.getByText("학원에서 별도로 연락드리겠습니다.");
    expect((await contact.boundingBox())!.y + (await contact.boundingBox())!.height).toBeLessThan((await nav.boundingBox())!.y);
    await page.screenshot({ path: test.info().outputPath("contact.png") });
    await options.getByRole("radio", { name: /화요 A반 15:50–16:50/ }).check();
    await expect(options.getByText("15:50–16:50", { exact: true })).toBeVisible();
    await expect(page.getByText(/실제 보강 시간/)).toHaveCount(0);
    const absence = page.getByText(/Python C1 · .*12. 5.*2회차 결석 보강/);
    await expect(absence).toBeVisible();
    const boxes = await options.locator("label").evaluateAll(labels => labels.map(label => label.getBoundingClientRect()));
    expect(boxes[0].height).toBeGreaterThanOrEqual(44);
    expect(boxes[0].height).toBe(boxes[1].height);
    expect(boxes[0].top).toBe(boxes[1].top);
    await expect(page.getByText("학원에서 별도로 연락드리겠습니다.")).toHaveCount(0);
    await expect(options.getByRole("radio", { checked: true })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: test.info().outputPath("pick.png"), fullPage: true });
    await page.getByRole("button", { name: "보강 확정하기" }).click();
    await expect.poll(() => state.selections).toEqual([{ sessionId: 98765, version: 3, slotKey: "last" }]);
    await expect(page.getByRole("status")).toContainText("15:50–16:50");
    await expect(page.getByRole("status")).toContainText("Python 화요 A반 · 3강의실");
    await expect(absence).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("confirmed.png"), fullPage: true });
  });
}

test("연락 요청 실패 시 연락 안내를 표시하지 않고 다시 시도할 수 있다", async ({ page }) => {
  const state = await setup(page);
  state.contactFailure = true;
  await enterParent(page);
  await page.getByRole("link", { name: "시간 고르기" }).click();
  const contact = page.getByRole("button", { name: "맞는 시간이 없어요" });
  await contact.click();
  await expect(page.getByText(/연락 요청을 확인하지 못했어요/)).toBeVisible();
  await expect(page.getByText("학원에서 별도로 연락드리겠습니다.")).toHaveCount(0);
  state.contactFailure = false;
  await contact.click();
  await expect(page.getByText("학원에서 별도로 연락드리겠습니다.")).toBeVisible();
});

test("공개된 시간이 모두 만료된 뒤에도 학원에 연락을 요청할 수 있다", async ({ page }) => {
  const state = await setup(page);
  state.empty = true;
  await enterParent(page, "/parent/makeup/1");
  await page.getByRole("button", { name: "맞는 시간이 없어요" }).click();
  await expect(page.getByText("학원에서 별도로 연락드리겠습니다.")).toBeVisible();
  expect(state.contactRequested).toBe(true);
});
