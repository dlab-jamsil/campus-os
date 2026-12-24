import { mkdir } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, test, type AuthMockOptions } from "./support/core-flow-fixture";

// 모의 서버의 오늘은 2026-08-22(토)이고, 2026-08-29은 다음 주 토요 수업(회차 46030)이다.
const today = "2026-08-22";
const nextWeek = "2026-08-29";
const shotDir = process.env.PLANNED_ABSENCE_SHOTS;

async function openAttendance(page: Page, date: string, options: AuthMockOptions = {}) {
  await page.clock.setFixedTime(new Date(`${today}T01:30:00Z`));
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, options);
  await page.goto(`/attendance?date=${date}`);
  await loginAs(page, "Young 강사");
  await expect(page.getByRole("group", { name: "샘플학생01 출결 상태" })).toBeVisible();
  return mock;
}

const capture = async (page: Page, name: string) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (!shotDir) return;
  await mkdir(shotDir, { recursive: true });
  await page.screenshot({ path: `${shotDir}/199-${name}-${page.viewportSize()!.width}.png`, fullPage: true, animations: "disabled" });
};

for (const [width, height] of [[1280, 720], [768, 1024], [390, 844]] as const) {
  test(`다가올 수업의 결석은 결석 예정으로 등록하고 취소한다 ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const mock = await openAttendance(page, nextWeek);
    const status = page.getByRole("group", { name: "샘플학생01 출결 상태" });

    // 다가올 수업에서 결석을 누르면 결석으로 저장하지 않고 결석 예정 입력으로 보낸다.
    await status.getByRole("button", { name: "결석" }).click();
    const form = page.getByRole("form", { name: "샘플학생01 결석 예정 등록" });
    await expect(form).toBeVisible();
    await expect(form.getByLabel(/결석 예정 사유/)).toBeFocused();
    await expect(form).toContainText("다가올 수업은 결석 대신 결석 예정으로 기록해요.");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(mock.getAttendanceMutations()).toEqual([]);
    await form.getByLabel(/결석 예정 사유/).fill("가족 여행");
    await capture(page, "register");

    await form.getByRole("button", { name: "샘플학생01 결석 예정 등록" }).click();
    await expect(page.getByText("샘플학생01 학생의 결석 예정을 등록했어요.")).toBeVisible();
    expect(mock.getPlannedAbsenceMutations()).toEqual([{ method: "POST", path: "/api/v1/attendance/planned-absences", body: { enrollmentId: 46008, sessionId: 46030, reason: "가족 여행" } }]);
    const row = page.getByRole("row", { name: /샘플학생01/ }).first();
    const badge = row.locator('[data-status="결석 예정"]');
    await expect(badge).toBeVisible();
    await expect(badge).toHaveAttribute("data-tone", "progress");
    await expect(row.getByText("가족 여행")).toBeVisible();
    await expect(status.getByRole("button", { name: "미도착" })).toHaveAttribute("aria-pressed", "true");

    // 배지와 사유는 학생 칸 안에 머문다.
    const cell = await row.getByRole("rowheader").boundingBox();
    const badgeBox = await badge.boundingBox();
    expect(badgeBox!.x).toBeGreaterThanOrEqual(cell!.x);
    expect(badgeBox!.x + badgeBox!.width).toBeLessThanOrEqual(cell!.x + cell!.width);

    const panel = page.getByRole("region", { name: "샘플학생01 결석 예정" });
    await expect(panel).toContainText("가족 여행");
    await expect(panel).toContainText("Young");
    const cancel = panel.getByRole("button", { name: "샘플학생01 결석 예정 취소" });
    const cancelBox = await cancel.boundingBox();
    expect(cancelBox!.height).toBeGreaterThanOrEqual(width >= 900 ? 36 : 44);
    await capture(page, "planned");

    await cancel.click();
    const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog"));
    await expect(dialog).toContainText("샘플학생01 학생의 결석 예정을 취소할까요?");
    await expect(dialog).toContainText("Python C1 · 8/29 10:00");
    await expect(dialog).toContainText("사유: 가족 여행");
    await dialog.getByRole("button", { name: "결석 예정 취소" }).click();
    await expect(page.getByText("샘플학생01 학생의 결석 예정을 취소했어요.")).toBeVisible();
    await expect(badge).toHaveCount(0);
    expect(mock.getPlannedAbsenceMutations()[1]).toMatchObject({ method: "DELETE", path: expect.stringMatching(/\/planned-absences\/\d+$/), body: { version: 0 } });
    expect(mock.getPlannedAbsences()[0]).toMatchObject({ status: "CANCELLED", version: 1 });
    await expect(page.getByRole("form", { name: "샘플학생01 결석 예정 등록" })).toBeVisible();
  });
}

test("결석 예정 등록에 실패하면 입력한 사유를 그대로 두고 성공으로 표시하지 않는다", async ({ page }) => {
  const mock = await openAttendance(page, nextWeek, { plannedAbsenceFailureOnce: 500 });
  await page.getByRole("button", { name: "샘플학생01 출결 상세" }).click();
  const form = page.getByRole("form", { name: "샘플학생01 결석 예정 등록" });
  await form.getByLabel(/결석 예정 사유/).fill("병원 진료");
  await form.getByRole("button", { name: "샘플학생01 결석 예정 등록" }).click();

  await expect(form.getByRole("alert")).toHaveText("결석 예정을 등록하지 못했어요. 입력한 사유는 그대로 두었어요. 다시 시도해 주세요.");
  await expect(form.getByLabel(/결석 예정 사유/)).toHaveValue("병원 진료");
  await expect(page.locator('[data-status="결석 예정"]')).toHaveCount(0);
  await expect(page.getByText("결석 예정을 등록했어요.")).toHaveCount(0);

  await form.getByRole("button", { name: "샘플학생01 결석 예정 등록" }).click();
  await expect(page.getByText("샘플학생01 학생의 결석 예정을 등록했어요.")).toBeVisible();
  await expect(page.getByRole("row", { name: /샘플학생01/ }).first().getByText("병원 진료")).toBeVisible();
  expect(mock.getPlannedAbsences()).toHaveLength(1);
});

test("사유를 비우면 서버 기본 사유로 저장하고 이미 등록된 결석 예정은 그대로 둔다", async ({ page }) => {
  const mock = await openAttendance(page, nextWeek);
  await page.getByRole("button", { name: "샘플학생01 출결 상세" }).click();
  await page.getByRole("button", { name: "샘플학생01 결석 예정 등록" }).click();
  await expect(page.getByRole("row", { name: /샘플학생01/ }).first().getByText("보호자 사전 연락")).toBeVisible();
  expect(mock.getPlannedAbsenceMutations()[0].body).toEqual({ enrollmentId: 46008, sessionId: 46030 });
});

test("오늘 결석 예정이 있는 학생의 결석은 기존 확인창으로 기록하고 결석 예정이 닫힌다", async ({ page }) => {
  const mock = await openAttendance(page, today, { plannedAbsences: [{ enrollmentId: 46008, sessionId: 46009, reason: "가족 여행" }] });
  const row = page.getByRole("row", { name: /샘플학생01/ }).first();
  await expect(row.locator('[data-status="결석 예정"]')).toBeVisible();
  await row.getByRole("group", { name: "샘플학생01 출결 상태" }).getByRole("button", { name: "결석" }).click();

  const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog"));
  await expect(dialog).toContainText("샘플학생01 학생을 결석으로 기록할까요?");
  await expect(dialog).toContainText("보강 대상으로 등록됩니다.");
  await dialog.getByRole("button", { name: "결석 기록" }).click();
  await expect(page.getByRole("group", { name: "샘플학생01 출결 상태" }).getByRole("button", { name: "결석" })).toHaveAttribute("aria-pressed", "true");
  expect(mock.getAttendanceMutations()).toEqual([{ enrollmentId: "46008", sessionId: "46009", status: "ABSENT" }]);
  await expect(row.locator('[data-status="결석 예정"]')).toHaveCount(0);
  expect(mock.getPlannedAbsences()[0]).toMatchObject({ status: "APPLIED", version: 1 });
});

test("다른 곳에서 출결이 기록된 뒤 결석 예정을 등록하면 이유를 알리고 최신 명단을 다시 불러온다", async ({ page }) => {
  const mock = await openAttendance(page, today);
  await page.getByRole("button", { name: "샘플학생01 출결 상세" }).click();
  const form = page.getByRole("form", { name: "샘플학생01 결석 예정 등록" });
  await form.getByLabel(/결석 예정 사유/).fill("감기");
  // 태블릿에서 먼저 출석했다.
  await page.evaluate(async () => {
    await fetch("/api/v1/attendance/enrollments/46008/sessions/46009", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "PRESENT", expectedVersion: 0 }) });
  });
  const before = mock.getAttendanceRequestCount(today);
  await form.getByRole("button", { name: "샘플학생01 결석 예정 등록" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "이미 출결이 기록된 수업이에요. 최신 명단을 확인해 주세요." })).toBeVisible();
  await expect(page.getByRole("form", { name: "샘플학생01 결석 예정 등록" })).toHaveCount(0);
  await expect.poll(() => mock.getAttendanceRequestCount(today)).toBeGreaterThan(before);
  await expect(page.getByRole("group", { name: "샘플학생01 출결 상태" }).getByRole("button", { name: "출석" })).toHaveAttribute("aria-pressed", "true");
  expect(mock.getPlannedAbsences()).toEqual([]);
});

test("다가올 수업을 일괄 결석으로 저장하지 않고 결석 예정을 안내한다", async ({ page }) => {
  const mock = await openAttendance(page, nextWeek);
  await page.getByRole("checkbox", { name: "샘플학생01 선택" }).check();
  await page.getByRole("group", { name: "선택한 학생에게 적용할 출결" }).getByRole("button", { name: "결석" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "다가올 수업은 결석으로 저장하지 않아요." })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(mock.getAttendanceMutations()).toEqual([]);
});

test("학생 운영 요약에 다가올 결석 예정을 함께 표시한다", async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${today}T01:30:00Z`));
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { plannedAbsences: [{ enrollmentId: 46008, sessionId: 46030, reason: "가족 여행" }] });
  const requests: URL[] = [];
  page.on("request", (request) => { if (request.url().includes("/planned-absences")) requests.push(new URL(request.url())); });
  await page.route("**/api/v1/students/operation-summaries?*", route => route.fulfill({ json: { scope: { campusId: 1, kind: "CAMPUS", instructorId: null }, semesterId: 101, asOf: today, items: [{ studentId: 4, instructorIds: [2], unwrittenFeedbackCount: 0, attendanceSummary: { from: "2026-07-26", to: today, denominator: 4, present: 4, late: 0, absent: 0, notArrived: 0 }, semesterAttendance: null, semesterProgress: { startDate: "2026-07-01", endDate: "2026-09-30", currentWeek: 8, totalWeeks: 13 } }], nextCursor: null } }));
  await page.goto("/students?student=4&view=profile");
  await loginAs(page, "관리자");
  const summary = page.getByRole("region", { name: "현재 학기 운영 요약" }).first();
  await expect(summary).toContainText("결석 예정 1건");
  await expect(summary).toContainText("8월 29일(토) 10:00");
  await expect(summary).toContainText("가족 여행 · 데스크 등록");
  expect(requests[0].searchParams.get("from")).toBe(today);
  expect(requests[0].searchParams.get("to")).toBe("2026-11-22");
  expect(requests[0].searchParams.get("studentId")).toBe("4");
  expect(requests[0].searchParams.get("status")).toBe("ACTIVE");
  for (const [width, height] of [[1280, 720], [768, 1024], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await summary.scrollIntoViewIfNeeded();
    await capture(page, "student-summary");
  }
});

test("다가올 수업에 결석 예정이 이미 있으면 결석을 저장하지 않고 결석 예정 영역으로 초점을 옮긴다", async ({ page }) => {
  const mock = await openAttendance(page, nextWeek, { plannedAbsences: [{ enrollmentId: 46008, sessionId: 46030, reason: "가족 여행" }] });
  await page.getByRole("group", { name: "샘플학생01 출결 상태" }).getByRole("button", { name: "결석" }).click();
  await expect(page.getByRole("region", { name: "샘플학생01 결석 예정" })).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(mock.getAttendanceMutations()).toEqual([]);
  expect(mock.getPlannedAbsences()[0]).toMatchObject({ status: "ACTIVE" });
});

test("다가올 수업이 이미 출석으로 기록돼 있으면 결석을 저장하지 않고 이유만 안내한다", async ({ page }) => {
  const mock = await openAttendance(page, nextWeek);
  await page.evaluate(async () => {
    await fetch("/api/v1/attendance/enrollments/46008/sessions/46030", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "PRESENT", expectedVersion: 0 }) });
  });
  const dateInput = page.getByLabel("출결 날짜");
  await dateInput.fill(today);
  await expect(page.getByRole("group", { name: "샘플학생01 출결 상태" }).getByRole("button", { name: "미도착" })).toHaveAttribute("aria-pressed", "true");
  await dateInput.fill(nextWeek);
  const status = page.getByRole("group", { name: "샘플학생01 출결 상태" });
  await expect(status.getByRole("button", { name: "출석" })).toHaveAttribute("aria-pressed", "true");
  const before = mock.getAttendanceMutations().length;
  await status.getByRole("button", { name: "결석" }).click();
  await expect(page.getByText("다가올 수업은 결석으로 저장하지 않아요. 이미 출석으로 기록된 수업이라 결석 예정도 등록할 수 없어요.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(mock.getAttendanceMutations()).toHaveLength(before);
  await expect(status.getByRole("button", { name: "출석" })).toHaveAttribute("aria-pressed", "true");
});

test("데스크톱에서 상세를 펼친 뒤 출석으로 바꾸면 빈 상세 행을 남기지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openAttendance(page, today);
  const expand = page.getByRole("button", { name: "샘플학생01 출결 상세" });
  await expand.click();
  const detail = page.locator('[id="attendance-detail-46008:46009"]');
  await expect(detail.getByRole("form", { name: "샘플학생01 결석 예정 등록" })).toBeVisible();
  // 펼침 버튼은 이름 바로 옆에 둔다.
  const name = await page.getByRole("link", { name: "샘플학생01" }).boundingBox();
  const button = await expand.boundingBox();
  expect(button!.x - (name!.x + name!.width)).toBeLessThan(48);

  await page.getByRole("group", { name: "샘플학생01 출결 상태" }).getByRole("button", { name: "출석" }).click();
  await expect(page.getByRole("group", { name: "샘플학생01 출결 상태" }).getByRole("button", { name: "출석" })).toHaveAttribute("aria-pressed", "true");
  await expect(expand).toBeHidden();
  await expect(detail).toBeHidden();
  expect(await detail.boundingBox()).toBeNull();
  const row = await page.getByRole("row", { name: /샘플학생01 선택/ }).boundingBox();
  const table = await page.getByRole("table", { name: "오늘 수업 출결" }).boundingBox();
  expect(table!.y + table!.height - (row!.y + row!.height)).toBeLessThanOrEqual(1);
});

test("390px에서 결석 예정 등록 직후 하단 안내가 취소 버튼을 가리지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAttendance(page, nextWeek);
  await page.getByRole("button", { name: "샘플학생01 출결 상세" }).click();
  await page.getByRole("button", { name: "샘플학생01 결석 예정 등록" }).click();
  const toast = page.getByText("샘플학생01 학생의 결석 예정을 등록했어요.");
  await expect(toast).toBeVisible();
  const panel = page.getByRole("region", { name: "샘플학생01 결석 예정" });
  await expect(panel).toBeFocused();
  const cancel = await panel.getByRole("button", { name: "샘플학생01 결석 예정 취소" }).boundingBox();
  const toastBox = await toast.boundingBox();
  expect(cancel!.y + cancel!.height).toBeLessThanOrEqual(toastBox!.y - 8);
  await capture(page, "registered-viewport");
});
