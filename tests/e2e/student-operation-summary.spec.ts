import { mkdir } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installLifecycleMock } from "./support/student-lifecycle-fixture";

const item = { semesterAttendance: { from: "2026-09-01", to: "2026-12-05", denominator: 12, present: 8, late: 2, absent: 1, notArrived: 1 }, studentId: 4, instructorIds: [2], attendanceSummary: { from: "2026-11-08", to: "2026-12-05", denominator: 8, present: 4, late: 1, absent: 2, notArrived: 1 }, unwrittenFeedbackCount: 3, semesterProgress: { startDate: "2026-09-01", endDate: "2026-12-31", currentWeek: 14, totalWeeks: 18 } };
async function mockSummary(page: Page, options: { status?: number; assigned?: boolean; empty?: boolean } = {}) {
  const requests: URL[] = [];
  let status = options.status;
  await page.route("**/api/v1/students/operation-summaries?*", async route => {
    const url = new URL(route.request().url()); requests.push(url);
    if (status) return route.fulfill({ status, json: { timestamp: "2026-12-05T00:00:00Z", status, code: "ERROR", message: "error", fieldErrors: {} } });
    return route.fulfill({ json: { scope: { campusId: 1, kind: options.assigned ? "ASSIGNED" : "CAMPUS", instructorId: options.assigned ? 2 : null }, semesterId: 101, asOf: "2026-12-05", items: options.empty ? [] : [item], nextCursor: null } });
  });
  await page.route("**/api/v1/operations/return-alerts", route => route.fulfill({ json: { scope: { campusId: 1, kind: options.assigned ? "ASSIGNED" : "CAMPUS", instructorId: options.assigned ? 2 : null }, asOf: "2026-12-05", items: [{ studentId: 4, studentName: "샘플학생01", pauseId: 70, returnDate: "2026-12-12", alertStartDate: "2026-12-05" }] } }));
  return { requests, recover: () => { status = undefined; } };
}

test("현재 페이지 ID를 한 번 조회하고 분모·네 출결 상태·미작성 수를 표시한다", async ({ page }) => {
  const mock = await mockSummary(page);
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  const row = page.getByRole("row", { name: /샘플학생01/ });
  await expect(row).toContainText("정규 수업 8회");
  await expect(row).toContainText("출석 4 · 지각 1"); await expect(row).toContainText("결석 2 · 미도착 1");
  await expect(row).toContainText("미작성 3건");
  expect(mock.requests).toHaveLength(1);
  expect(mock.requests[0].searchParams.get("semesterId")).toBe("101");
  expect(mock.requests[0].searchParams.getAll("studentIds")).toContain("4");
  expect(mock.requests[0].searchParams.has("studentId")).toBe(false);
  await expect(row).not.toContainText("%");
});

test("요약 응답을 기다리는 동안 출결과 피드백을 빈 기록으로 표시하지 않는다", async ({ page }) => {
  await mockSummary(page, { empty: true });
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/students/operation-summaries?*", async route => {
    await pending;
    await route.fallback();
  });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  const row = page.getByRole("row", { name: /샘플학생01/ });
  try {
    await expect(row.getByText("요약 불러오는 중", { exact: true })).toHaveCount(3);
    await expect(row.getByRole("img", { name: "기록 없음" })).toHaveCount(0);
  } finally {
    release();
  }
  await expect(row.getByRole("img", { name: "기록 없음" })).toHaveCount(2);
});

for (const [status, message] of [[403, "요약을 볼 권한"], [404, "학기 또는 학생"], [500, "서버에서 요약"]] as const) test(`${status} 오류를 구분하고 목록을 보존한 채 재시도한다`, async ({ page }) => {
  const mock = await mockSummary(page, { status });
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
  const row = page.getByRole("row", { name: /샘플학생01/ });
  await expect(row.getByText("요약 오류", { exact: true })).toHaveCount(3);
  await expect(row.getByRole("img", { name: "기록 없음" })).toHaveCount(0);
  await expect(page.getByRole("row", { name: /샘플학생01/ })).not.toContainText("미작성 0건");
  mock.recover(); await page.getByRole("button", { name: "요약 다시 불러오기" }).click();
  await expect(page.getByRole("row", { name: /샘플학생01/ })).toContainText("미작성 3건");
});

test("401은 공통 인증 정책에 따라 로그인 만료를 안내한다", async ({ page }) => {
  await mockSummary(page, { status: 401 });
  await page.goto("/students"); await loginAs(page, "관리자", { expectAuthenticatedPage: false });
  await expect(page.getByRole("alert")).toContainText("로그인 시간이 만료되었습니다");
  await expect(page.getByRole("heading", { name: "로그인", exact: true })).toBeVisible();
});

test("페이지를 바꾸면 새 페이지 학생 ID만 한 번 조회한다", async ({ page }) => {
  const mock = await mockSummary(page);
  await page.route("**/api/v1/students?*", async route => {
    const url = new URL(route.request().url());
    const second = url.searchParams.get("page") === "1";
    await route.fulfill({ json: { items: [{ studentId: second ? 5 : 4, name: second ? "다음학생" : "샘플학생01", grade: "초5", status: "ACTIVE", primaryGuardianRelationId: null, primaryGuardianId: null, primaryGuardianName: null, primaryGuardianPhone: null, activeEnrollments: [], progressSummaries: [], feedbackStatus: "DRAFT", latestMemo: null }], page: second ? 1 : 0, size: 20, totalElements: 21, totalPages: 2 } });
  });
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await expect(page.getByRole("row", { name: /샘플학생01/ })).toContainText("정규 수업 8회");
  await page.getByRole("button", { name: "다음 페이지" }).click();
  await expect(page.getByRole("row", { name: /다음학생/ })).toContainText("해당 학기 수강 없음");
  expect(mock.requests.map(url => url.searchParams.getAll("studentIds"))).toEqual([["4"], ["5"]]);
});

test("복귀 알림 실패는 홈을 보존하고 재시도 뒤 빈 결과를 구분한다", async ({ page }) => {
  await mockSummary(page);
  let failed = true;
  await page.route("**/api/v1/operations/return-alerts", route => route.fulfill(failed ? { status: 500, json: {} } : { json: { scope: { kind: "CAMPUS" }, asOf: "2026-12-05", items: [] } }));
  await page.goto("/"); await loginAs(page, "관리자");
  const alerts = page.getByRole("region", { name: "복귀 예정 학생" });
  await expect(alerts).toContainText("서버에서 요약");
  failed = false;
  await alerts.getByRole("button", { name: "요약 다시 불러오기" }).click();
  await expect(alerts).toContainText("7일 안에 복귀할 학생이 없습니다");
});

for (const width of [390, 768, 1280]) test(`${width}px 학생 목록은 빈 출결과 피드백을 기록 없음으로 구분한다`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
  await mockSummary(page, { empty: true });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  const row = page.getByRole("row", { name: /샘플학생01/ });
  await expect(row).toContainText("학기 정보 확인 필요");
  const missing = row.getByRole("img", { name: "기록 없음" });
  if (width <= 1050) {
    await expect(missing).toHaveCount(0);
    await expect(row.getByText("—", { exact: true }).first()).toBeHidden();
  } else {
    await expect(missing).toHaveText(["—", "—"]);
    await expect(row).not.toContainText("보호자 ·");
    const phone = row.getByText("010-0000-5678", { exact: true });
    await expect(phone).toHaveCSS("font-variant-numeric", "tabular-nums");
    expect(await phone.evaluate(node => node.scrollWidth <= node.clientWidth && node.offsetHeight < 2 * parseFloat(getComputedStyle(node).lineHeight))).toBe(true);
  }
  await page.screenshot({ path: testInfo.outputPath(`directory-${width}.png`) });
});

test("빈 요약은 0건 대신 학기 수강 없음으로 안내한다", async ({ page }) => {
  await mockSummary(page, { empty: true });
  await page.goto("/students?student=4&view=profile"); await loginAs(page, "관리자");
  await expect(page.getByRole("region", { name: "현재 학기 운영 요약" })).toContainText("해당 학기에 수강 이력이 없습니다");
});

test("담당 범위 홈 알림은 프로필로 연결한다", async ({ page }) => {
  await mockSummary(page, { assigned: true });
  const detailRequests: string[] = [];
  page.on("request", request => { if (/\/api\/v1\/students\/\d+$/.test(new URL(request.url()).pathname)) detailRequests.push(request.url()); });
  await page.goto("/"); await loginAs(page, "Young 강사");
  const alerts = page.getByRole("region", { name: "복귀 예정 학생" });
  await expect(alerts).toContainText("담당 학생 기준");
  await expect(alerts).toContainText("2026-12-12 복귀 예정");
  await expect(alerts.getByRole("link", { name: "샘플학생01", exact: true })).toBeVisible();
  expect(detailRequests).toEqual([]);
  await alerts.getByRole("link").click();
  await expect(page).toHaveURL(/students\?student=4&view=profile/);
  await expect(page.getByRole("region", { name: "현재 학기 운영 요약" })).toContainText("담당 학생 기준");
});

for (const width of [1280, 768, 390]) test(`목록·프로필·휴원·홈 요약 ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
  const mock = await mockSummary(page); await installLifecycleMock(page);
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  const row = page.getByRole("row", { name: /샘플학생01/ });
  await expect(row.getByText("정규 수업 8회")).toBeVisible();
  await expect(row.getByText("미작성 3건")).toBeVisible();
  const capture = async (name: string) => { expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); if (process.env.STUDENT_SUMMARY_CAPTURE) { await mkdir("docs/reviews/555-student-summary", { recursive: true }); await page.screenshot({ path: `docs/reviews/555-student-summary/${name}-${width}.png`, fullPage: name === "home" || name === "list" }); } };
  const rowBox = await row.boundingBox();
  for (const text of ["정규 수업 8회", "미작성 3건"]) {
    const box = await row.getByText(text).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(rowBox!.x);
    expect(box!.x + box!.width).toBeLessThanOrEqual(rowBox!.x + rowBox!.width);
  }
  await capture("list");
  await page.goto("/students?student=4&view=profile");
  await expect(page.getByRole("region", { name: "현재 학기 운영 요약" })).toContainText("학기 14 / 18주");
  expect(mock.requests.some(url => url.searchParams.get("studentId") === "4")).toBe(true);
  await capture("profile");
  await page.getByRole("button", { name: "휴원 등록" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("region", { name: "학기 주차 요약" })).toContainText("학기 14 / 18주");
  await capture("hold");
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await page.goto("/");
  await expect(page.getByRole("region", { name: "복귀 예정 학생" })).toContainText("2026-12-12 복귀 예정");
  await capture("home");
});

test("프로필 학기 출석은 기본 학기 단건 요약의 출석과 지각 합계다", async ({ page }) => {
  const mock = await mockSummary(page);
  await page.goto("/students?student=4&view=profile"); await loginAs(page, "관리자");
  await expect(page.getByText("이번 학기 출석 10/12회", { exact: false })).toBeVisible();
  expect(mock.requests.some(url => url.searchParams.get("studentId") === "4" && url.searchParams.get("semesterId") === "101")).toBe(true);
});
