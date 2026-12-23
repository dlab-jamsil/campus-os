import type { Locator, Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-09-18T17:00:00Z"));
});

async function dropStudent(page: Page, student: Locator, target: Locator) {
  await student.hover();
  const box = await student.boundingBox();
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2 + 12, box!.y + box!.height / 2, { steps: 3 });
  await expect(student).toHaveAttribute("aria-pressed", "true");
  await target.hover();
  await page.mouse.up();
}

async function openAssignment(page: Parameters<typeof loginAs>[0]) {
  await page.goto("/schedule"); await loginAs(page, "관리자");
  if (page.viewportSize()?.width === 390) await page.getByRole("button", { name: "시간표 더보기" }).click();
  await page.getByRole("button", { name: "학생 배정", exact: true }).click();
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await expect(page.locator('[data-class-id="46007"]').getByRole("button", { name: "샘플학생01 이동 선택" })).toBeVisible();
}

test("학생 이름을 다른 반으로 끌면 최신 수강 version과 오늘 날짜로 이동한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await openAssignment(page);
  const source = page.locator('[data-class-id="46007"]');
  const target = page.locator('[data-class-id="46008"]');
  const today = "2026-09-19";
  await dropStudent(page, source.getByRole("button", { name: "샘플학생01 이동 선택" }), target);
  await expect(target.getByRole("button", { name: "샘플학생01 이동 선택" })).toBeVisible();
  await expect(source.getByRole("button", { name: "샘플학생01 이동 선택" })).toHaveCount(0);
  expect(mock.getScheduleMutations()).toEqual([{ path: "/api/v1/academic/classes/46008/enrollment-transfers", body: { source: { enrollmentId: 902, sourceVersion: 4 }, effectiveDate: today, idempotencyKey: expect.any(String) } }]);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
test(`${viewport.width}px에서 이동 충돌 뒤 재시도해도 선택한 토요일과 명단을 유지한다`, async ({ page }, testInfo) => {
  await page.setViewportSize(viewport);
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { assignmentConflictOnce: true });
  await openAssignment(page);
  const source = page.locator('[data-class-id="46007"]');
  const target = page.locator('[data-class-id="46008"]');
  await source.getByRole("button", { name: "샘플학생01 이동 선택" }).click();
  await target.getByRole("button", { name: /스크래치 프로젝트/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "내용이 바뀌었거나 이미 처리된 작업이에요." }).first()).toBeVisible();
  await expect(source.getByRole("button", { name: "샘플학생01 이동 선택" })).toBeVisible();
  await expect(target.getByRole("button", { name: "샘플학생01 이동 선택" })).toHaveCount(0);
  await target.getByRole("button", { name: /스크래치 프로젝트/ }).click();
  await expect(target.getByRole("button", { name: "샘플학생01 이동 선택" })).toBeVisible();
  await expect(page.getByRole("button", { name: "토요일", exact: true })).toHaveAttribute("aria-pressed", "true");
  const attempts = mock.getScheduleMutations();
  expect(attempts).toHaveLength(2); expect(attempts[1]).toEqual(attempts[0]);
  await page.screenshot({ path: testInfo.outputPath("schedule-after-transfer.png") });
});
}

test("같은 반에 드롭하면 이동하지 않고 반 제목의 기존 명단 편집을 유지한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await openAssignment(page);
  const source = page.locator('[data-class-id="46007"]');
  await dropStudent(page, source.getByRole("button", { name: "샘플학생01 이동 선택" }), source);

  expect(mock.getScheduleMutations()).toEqual([]);
  await source.getByRole("button").filter({ hasText: "토요 파이썬" }).click();
  const dialog = page.getByRole("region", { name: "시간표 학생 배정" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("샘플학생01", { exact: true })).toBeVisible();
});
