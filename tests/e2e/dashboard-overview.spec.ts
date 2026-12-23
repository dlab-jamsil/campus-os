import type { Locator } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { expect, loginAs, test } from "./support/core-flow-fixture";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-25T11:00:00+09:00"));
});

test("운영 홈은 학기 노선 띠, 지금 수업, 연락할 학생과 일정 변경을 첫 화면에 보여준다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/dashboard");
  await loginAs(page, "관리자");

  const line = page.getByRole("region", { name: "2026 가을학기 학기 노선" });
  await expect(line.locator('li[aria-current="step"]')).toContainText("4주");
  await expect(line).toContainText("개강 후 4주차");

  await expect(page.getByText("10:00–12:00 수업 중 · 1개 반", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /미도착 · 지각/ })).toBeVisible();

  const contacts = page.getByRole("region", { name: "연락할 학생" });
  await expect(contacts.getByRole("listitem").filter({ hasText: "샘플학생01" })).toContainText("미도착");
  await expect(contacts).toBeInViewport();
  const contact = contacts.getByRole("listitem").filter({ hasText: "샘플학생01" });
  await expect(contact).toContainText("010-****-5678");
  await expect(contact).not.toContainText("김보호");
  await contact.getByRole("button", { name: "샘플학생01 보호자 번호 보기" }).click();
  await expect(contact.getByRole("link", { name: "010-0000-5678" })).toHaveAttribute("href", "tel:01000005678");

  const changes = page.getByRole("region", { name: "일정 변경" });
  await expect(changes.getByText("보강 날짜를 정해야 하는 학생 1명")).toBeVisible();
  await expect(changes.getByRole("listitem").filter({ hasText: "이서윤" })).toContainText("8/27");

  await changes.getByRole("button", { name: "보강 관리" }).click();
  await expect(page).toHaveURL(/\/attendance\?view=makeup$/);
});

test("오늘 공유된 내용은 입력창을 유지하고 확인을 기다리는 전달을 위에 둔다", async ({ page }) => {
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const panel = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "오늘 공유된 내용" }) });
  await expect(panel.locator("article").first()).toHaveAttribute("data-awaiting", "true");
  await expect(panel.getByText("확인 대기", { exact: true })).toBeVisible();
  await expect(panel.getByPlaceholder("공유할 내용을 입력하세요.")).toBeVisible();
});

test("390px 운영 홈은 공유 내용, 연락할 학생, 시간표 순으로 쌓이고 가로로 넘치지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const top = async (name: string) => (await page.getByRole("heading", { name, exact: true }).boundingBox())!.y;
  await expect(page.getByRole("heading", { name: "연락할 학생" })).toBeVisible();
  const header = page.getByRole("region", { name: "연락할 학생" }).locator("header");
  await expect(header.getByRole("button", { name: /문자 발송/ })).toBeVisible();
  const track = page.getByRole("region", { name: "개강일 기준 주차별 시작일" });
  await expect.poll(() => track.evaluate(node => {
    const week = node.querySelector('[aria-current="step"]')!.getBoundingClientRect();
    const line = node.getBoundingClientRect();
    return Math.abs(week.left + week.width / 2 - line.left - line.width / 2);
  })).toBeLessThan(1);
  expect(await top("오늘 공유된 내용")).toBeLessThan(await top("연락할 학생"));
  expect(await top("연락할 학생")).toBeLessThan(await top("오늘 시간표"));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

const contactTask = (overrides: Record<string, unknown> = {}) => ({ id: "ATTENDANCE_NOT_ARRIVED-46009-46008", reason: "ATTENDANCE_NOT_ARRIVED", status: "PENDING", completedAt: null, completedBy: null, version: 0, ...overrides });
const todayWith = (task: Record<string, unknown> | null, status = "NOT_ARRIVED") => ({
  date: "2026-08-25", items: [{
    attendanceId: null, version: 0, enrollmentId: 46008, sessionId: 46009, studentId: 4, studentName: "샘플학생01", grade: "초5",
    courseId: 46001, courseName: "Python C1", instructorId: 2, instructorName: "Young", scheduledAt: "10:00:00", checkedAt: null,
    status, guardianRelationship: "MOTHER", guardianName: "김보호", guardianPhone: "010-****-5678", smsStatus: "SENT", contactTask: task,
  }],
  summary: { totalCount: 1, checkedCount: 0, lateCount: 0, notArrivedCount: 1, absentCount: 0, smsAttentionCount: 0 },
  page: 0, size: 100, totalElements: 1, totalPages: 1,
});
// 행의 "연락 완료"는 메모 영역을 연다. 저장은 그 안의 "연락 완료 저장"에서 한다.
const saveContact = async (scope: Locator, note?: string) => {
  await scope.getByRole("button", { name: "샘플학생01 연락 완료 기록" }).click();
  const detail = scope.getByRole("group", { name: "샘플학생01 연락 기록" });
  if (note !== undefined) await detail.getByLabel(/연락 결과 메모/).fill(note);
  await detail.getByRole("button", { name: "연락 완료 저장" }).click();
};
const completed = contactTask({ status: "COMPLETED", completedAt: "2026-08-25T02:02:00Z", completedBy: { accountId: 1, name: "캠퍼스 관리자" }, version: 1 });

test("연락 완료는 서버 저장 결과로 바뀌고 명단을 다시 불러온 뒤 완료자와 시각을 보여준다", async ({ page }) => {
  let task: Record<string, unknown> = contactTask();
  let todayRequests = 0;
  await page.route("**/api/v1/attendance/today?*", route => { todayRequests += 1; return route.fulfill({ json: todayWith(task) }); });
  const bodies: Array<Record<string, unknown>> = [];
  await page.route("**/api/v1/contact-tasks/*/completion", async route => {
    bodies.push(route.request().postDataJSON());
    task = completed;
    await route.fulfill({ json: { ...completed, note: null } });
  });
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const contacts = page.getByRole("region", { name: "연락할 학생" });
  const row = contacts.getByRole("listitem").filter({ hasText: "샘플학생01" });
  await expect(row).toContainText("어머니");
  await expect(row).not.toContainText("김보호");
  await expect(contacts.locator("header")).toContainText("1명");
  const before = todayRequests;
  await saveContact(row);
  await expect(row).toContainText("연락 완료");
  await expect(row.getByRole("group", { name: "샘플학생01 연락 기록" })).toHaveCount(0);
  await expect(row).toContainText("11:02 · 캠퍼스 관리자");
  await expect(row.getByRole("button", { name: /연락 완료/ })).toHaveCount(0);
  await expect(contacts.locator("header")).toContainText("0명");
  await expect(contacts.locator("header")).toContainText("연락 완료 1명");
  expect(todayRequests).toBeGreaterThan(before);
  expect(bodies).toEqual([{ expectedVersion: 0, note: null, idempotencyKey: expect.any(String) }]);
});

test("저장 결과를 확인하지 못하면 성공으로 표시하지 않고 같은 키로 다시 시도한다", async ({ page }) => {
  let task: Record<string, unknown> = contactTask();
  await page.route("**/api/v1/attendance/today?*", route => route.fulfill({ json: todayWith(task) }));
  const keys: string[] = [];
  const notes: unknown[] = [];
  await page.route("**/api/v1/contact-tasks/*/completion", async route => {
    keys.push((route.request().postDataJSON() as { idempotencyKey: string }).idempotencyKey);
    notes.push((route.request().postDataJSON() as { note: unknown }).note);
    if (keys.length === 1) return route.fulfill({ status: 503, json: { code: "SERVICE_UNAVAILABLE", message: "잠시 후 다시 시도해 주세요." } });
    task = completed;
    return route.fulfill({ json: { ...completed, note: null } });
  });
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const row = page.getByRole("region", { name: "연락할 학생" }).getByRole("listitem").filter({ hasText: "샘플학생01" });
  await saveContact(row, "어머니와 통화");
  await expect(row.getByRole("alert")).toContainText("저장 결과를 확인하지 못했습니다.");
  await expect(row).not.toContainText("캠퍼스 관리자");
  const retry = row.getByRole("button", { name: "샘플학생01 연락 완료 다시 시도" });
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(row).toContainText("11:02 · 캠퍼스 관리자");
  await expect(row.getByRole("alert")).toHaveCount(0);
  expect(keys).toHaveLength(2);
  expect(keys[1]).toBe(keys[0]);
  expect(notes).toEqual(["어머니와 통화", "어머니와 통화"]);
});

test("다른 사람이 먼저 기록한 충돌은 최신 명단과 이력을 다시 불러와 그 완료자를 보여주고 메모를 지우지 않는다", async ({ page }) => {
  let task: Record<string, unknown> = contactTask();
  await page.route("**/api/v1/attendance/today?*", route => route.fulfill({ json: todayWith(task) }));
  await page.route("**/api/v1/contact-tasks/*/history", route => route.fulfill({ json: { id: "ATTENDANCE_NOT_ARRIVED-46009-46008", reason: "ATTENDANCE_NOT_ARRIVED", status: "COMPLETED", version: 1, items: [{ version: 1, completedAt: "2026-08-25T01:58:00Z", completedBy: { accountId: 7, name: "Julie" }, note: "아버지가 데려다준다고 함" }] } }));
  await page.route("**/api/v1/contact-tasks/*/completion", route => {
    task = contactTask({ status: "COMPLETED", completedAt: "2026-08-25T01:58:00Z", completedBy: { accountId: 7, name: "Julie" }, version: 1 });
    return route.fulfill({ status: 409, json: { code: "CONTACT_TASK_VERSION_CONFLICT", message: "다른 사용자가 먼저 기록했습니다." } });
  });
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const row = page.getByRole("region", { name: "연락할 학생" }).getByRole("listitem").filter({ hasText: "샘플학생01" });
  await saveContact(row, "어머니와 통화");
  await expect(row.getByRole("alert")).toHaveText("다른 사람이 먼저 기록했습니다. 최신 명단을 다시 불러왔습니다.");
  await expect(row).toContainText("10:58 · Julie");
  await expect(row).not.toContainText("캠퍼스 관리자");
  const detail = row.getByRole("group", { name: "샘플학생01 연락 기록" });
  await expect(detail.getByRole("list", { name: "연락 이력" })).toContainText("아버지가 데려다준다고 함");
  await expect(detail.getByLabel("다시 연락한 결과 메모")).toHaveValue("어머니와 통화");
});

test("출결이 바뀌어 대상이 아니면 명단을 다시 불러오고 패널에 이유를 남긴다", async ({ page }) => {
  let status = "NOT_ARRIVED";
  await page.route("**/api/v1/attendance/today?*", route => route.fulfill({ json: todayWith(status === "NOT_ARRIVED" ? contactTask() : null, status) }));
  await page.route("**/api/v1/contact-tasks/*/completion", route => {
    status = "PRESENT";
    return route.fulfill({ status: 404, json: { code: "CONTACT_TASK_NOT_TARGET", message: "연락 대상이 아닙니다." } });
  });
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const contacts = page.getByRole("region", { name: "연락할 학생" });
  await saveContact(contacts);
  await expect(contacts.getByRole("alert")).toContainText("샘플학생01 출결이 바뀌어 더 이상 연락 대상이 아닙니다.");
  await expect(contacts.getByRole("listitem")).toHaveCount(0);
  await expect(contacts).toContainText("지금 연락할 학생이 없습니다.");
  await contacts.getByRole("button", { name: "닫기" }).click();
  await expect(contacts.getByRole("alert")).toHaveCount(0);
});

test("contactTask가 없는 이전 응답에서는 연락 완료 버튼 없이 기존 행을 보여준다", async ({ page }) => {
  await page.route("**/api/v1/attendance/today?*", route => {
    const body = todayWith(null);
    delete (body.items[0] as Record<string, unknown>).contactTask;
    return route.fulfill({ json: body });
  });
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const row = page.getByRole("region", { name: "연락할 학생" }).getByRole("listitem").filter({ hasText: "샘플학생01" });
  await expect(row).toContainText("미도착");
  await expect(row.getByRole("button", { name: /연락 완료/ })).toHaveCount(0);
});

test("연락 결과 메모를 500자까지 남기고 이력에서 작성자·시각·메모를 최신순으로 확인한 뒤 다시 연락을 기록한다", async ({ page }) => {
  let task: Record<string, unknown> = contactTask();
  const items: Array<Record<string, unknown>> = [];
  const bodies: Array<Record<string, unknown>> = [];
  let historyRequests = 0;
  await page.route("**/api/v1/attendance/today?*", route => route.fulfill({ json: todayWith(task) }));
  await page.route("**/api/v1/contact-tasks/*/completion", route => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    bodies.push(body);
    const version = Number(body.expectedVersion) + 1;
    const completedAt = version === 1 ? "2026-08-25T02:02:00Z" : "2026-08-25T02:20:00Z";
    items.unshift({ version, completedAt, completedBy: { accountId: 1, name: "캠퍼스 관리자" }, note: body.note });
    task = contactTask({ status: "COMPLETED", completedAt, completedBy: { accountId: 1, name: "캠퍼스 관리자" }, version });
    return route.fulfill({ json: { ...task, note: body.note } });
  });
  await page.route("**/api/v1/contact-tasks/*/history", route => {
    historyRequests += 1;
    expect(route.request().url()).toContain("/v1/contact-tasks/ATTENDANCE_NOT_ARRIVED-46009-46008/history");
    return route.fulfill({ json: { id: "ATTENDANCE_NOT_ARRIVED-46009-46008", reason: "ATTENDANCE_NOT_ARRIVED", status: items.length ? "COMPLETED" : "PENDING", version: items.length, items } });
  });
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const row = page.getByRole("region", { name: "연락할 학생" }).getByRole("listitem").filter({ hasText: "샘플학생01" });

  const open = row.getByRole("button", { name: "샘플학생01 연락 완료 기록" });
  await open.click();
  await expect(open).toHaveAttribute("aria-expanded", "true");
  const detail = row.getByRole("group", { name: "샘플학생01 연락 기록" });
  const memo = detail.getByLabel("연락 결과 메모");
  await expect(memo).toHaveAttribute("maxlength", "500");
  await memo.fill("가".repeat(501));
  await expect(memo).toHaveValue("가".repeat(500));
  await expect(detail).toContainText("500/500");
  // 취소하면 아무것도 저장하지 않고 닫는다.
  await detail.getByRole("button", { name: "취소" }).click();
  await expect(detail).toHaveCount(0);
  expect(bodies).toHaveLength(0);

  await saveContact(row, "  어머니와 통화, 20분 늦게 도착  ");
  await expect(row).toContainText("11:02 · 캠퍼스 관리자");
  expect(bodies[0]).toMatchObject({ expectedVersion: 0, note: "어머니와 통화, 20분 늦게 도착" });

  const history = row.getByRole("button", { name: "샘플학생01 연락 이력과 메모" });
  await history.click();
  await expect(history).toHaveAttribute("aria-expanded", "true");
  const list = detail.getByRole("list", { name: "연락 이력" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText("어머니와 통화, 20분 늦게 도착");
  await expect(list).toContainText("캠퍼스 관리자");

  await detail.getByRole("button", { name: "다시 연락 기록" }).click();
  await detail.getByLabel("다시 연락한 결과 메모").fill("도착 확인");
  await detail.getByRole("button", { name: "다시 연락 저장" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list.getByRole("listitem").first()).toContainText("도착 확인");
  await expect(list.getByRole("listitem").last()).toContainText("어머니와 통화");
  await expect(row).toContainText("11:20 · 캠퍼스 관리자");
  expect(bodies[1]).toMatchObject({ expectedVersion: 1, note: "도착 확인" });
  expect(bodies[1].idempotencyKey).not.toBe(bodies[0].idempotencyKey);
  expect(historyRequests).toBeGreaterThanOrEqual(2);
});

test("연락 이력을 불러오지 못하면 성공처럼 비워 두지 않고 다시 불러오기를 제공한다", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-08-25T11:00:00+09:00") });
  let fail = true;
  let historyRequests = 0;
  await page.route("**/api/v1/attendance/today?*", route => route.fulfill({ json: todayWith(completed) }));
  await page.route("**/api/v1/contact-tasks/*/history", route => {
    historyRequests += 1;
    return fail
      ? route.fulfill({ status: 503, json: { code: "SERVICE_UNAVAILABLE", message: "잠시 후 다시 시도해 주세요." } })
      : route.fulfill({ json: { id: "ATTENDANCE_NOT_ARRIVED-46009-46008", reason: "ATTENDANCE_NOT_ARRIVED", status: "COMPLETED", version: 1, items: [{ version: 1, completedAt: "2026-08-25T02:02:00Z", completedBy: { accountId: 1, name: "캠퍼스 관리자" }, note: null }] } });
  });
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const row = page.getByRole("region", { name: "연락할 학생" }).getByRole("listitem").filter({ hasText: "샘플학생01" });
  await row.getByRole("button", { name: "샘플학생01 연락 이력과 메모" }).click();
  const detail = row.getByRole("group", { name: "샘플학생01 연락 기록" });
  await expect(detail.getByRole("alert")).toContainText("연락 이력을 불러오지 못했습니다.");
  const initialHistoryRequests = historyRequests;
  // The dashboard clock rerenders the parent even when the contact version is unchanged.
  await page.clock.fastForward(60_000);
  await page.clock.runFor(100);
  await expect(detail.getByRole("alert")).toContainText("연락 이력을 불러오지 못했습니다.");
  expect(historyRequests).toBe(initialHistoryRequests);
  fail = false;
  await detail.getByRole("button", { name: "이력 다시 불러오기" }).click();
  await expect(detail.getByRole("list", { name: "연락 이력" })).toContainText("메모 없음");
  expect(historyRequests).toBe(initialHistoryRequests + 1);
  await detail.getByRole("button", { name: "닫기" }).click();
  await expect(detail).toHaveCount(0);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 연락 메모·이력 영역은 행 폭 안에서 열리고 버튼 높이를 지킨다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.route("**/api/v1/attendance/today?*", route => route.fulfill({ json: todayWith(completed) }));
    await page.route("**/api/v1/contact-tasks/*/history", route => route.fulfill({ json: { id: "ATTENDANCE_NOT_ARRIVED-46009-46008", reason: "ATTENDANCE_NOT_ARRIVED", status: "COMPLETED", version: 1, items: [{ version: 1, completedAt: "2026-08-25T02:02:00Z", completedBy: { accountId: 1, name: "캠퍼스 관리자" }, note: "어머니와 통화, 20분 늦게 도착 예정. 수업 끝나고 아버지가 데리러 오신다고 함." }] } }));
    await page.goto("/dashboard");
    await loginAs(page, "관리자");
    const row = page.getByRole("region", { name: "연락할 학생" }).getByRole("listitem").filter({ hasText: "샘플학생01" });
    await row.getByRole("button", { name: "샘플학생01 연락 이력과 메모" }).click();
    const detail = row.getByRole("group", { name: "샘플학생01 연락 기록" });
    await expect(detail.getByRole("list", { name: "연락 이력" })).toContainText("어머니와 통화");
    await detail.getByRole("button", { name: "다시 연락 기록" }).click();
    await expect(detail.getByLabel("다시 연락한 결과 메모")).toBeVisible();
    const minimum = viewport.width <= 1050 ? 44 : 40;
    // Measure the whole contract in one browser frame; scrolling/layout shifts between
    // separate boundingBox calls must not look like misaligned sibling buttons.
    const boxes = await detail.evaluate(element => {
      const rect = (node: Element) => node.getBoundingClientRect().toJSON();
      return {
        row: rect(element.closest("li")!), detail: rect(element),
        buttons: Array.from(element.querySelectorAll("form button")).map(rect),
        scrollWidth: document.documentElement.scrollWidth,
      };
    });
    expect(boxes.detail.x).toBeGreaterThanOrEqual(boxes.row.x);
    expect(boxes.detail.right).toBeLessThanOrEqual(boxes.row.right + 1);
    expect(boxes.buttons).toHaveLength(2);
    for (const button of boxes.buttons) expect(button.height).toBeGreaterThanOrEqual(minimum);
    expect(Math.abs(boxes.buttons[0].y - boxes.buttons[1].y)).toBeLessThanOrEqual(1);
    expect(boxes.scrollWidth).toBeLessThanOrEqual(viewport.width);
    if (process.env.CAPTURE_REVIEW === "1") {
      await mkdir("docs/reviews/596", { recursive: true });
      await detail.getByLabel("다시 연락한 결과 메모").fill("도착 확인, 수업 정상 참여");
      await page.getByRole("region", { name: "연락할 학생" }).screenshot({ path: `docs/reviews/596/a-home-${viewport.width}.png`, animations: "disabled" });
    }
  });
}
