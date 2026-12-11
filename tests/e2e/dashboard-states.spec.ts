import { expect, loginAs, test } from "./support/core-flow-fixture";

const attendance = (smsStatus: string) => ({
  date: "2026-08-25", items: [{
    attendanceId: null, version: 0, enrollmentId: 46008, sessionId: 46009, studentId: 4,
    studentName: "아주긴한국어학생이름", grade: "초5", courseId: 46001,
    courseName: "파이썬으로 함께 만드는 인공지능 프로젝트 심화 과정", instructorId: 2, instructorName: "Young",
    scheduledAt: "10:00:00", checkedAt: null, status: "NOT_ARRIVED", guardianRelationship: "MOTHER",
    guardianName: "김보호", guardianPhone: "010-****-5678", smsStatus,
  }],
  summary: { totalCount: 1, checkedCount: 0, lateCount: 0, notArrivedCount: 1, absentCount: 0, smsAttentionCount: 0 },
  page: 0, size: 100, totalElements: 1, totalPages: 1,
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-25T11:00:00+09:00"));
});

for (const [status, label] of [["NOT_SENT", "발송 안 함"], ["PENDING", "대기"], ["SENT", "발송 완료"], ["FAILED", "발송 실패"]]) {
  test(`연락할 학생은 서버 문자 ${status} 상태를 그대로 표시한다`, async ({ page }) => {
    await page.route("**/api/v1/attendance/today?*", route => route.fulfill({ json: attendance(status) }));
    await page.goto("/dashboard");
    await loginAs(page, "관리자");
    const contacts = page.getByRole("region", { name: "연락할 학생" });
    await expect(contacts.getByText(`문자 ${label}`, { exact: true })).toBeVisible();
    await expect(contacts.getByText("미도착", { exact: true })).toBeVisible();
  });
}

test("알 수 없는 문자 상태와 보강 조회 실패를 빈 목록이나 성공으로 표시하지 않고 재시도한다", async ({ page }) => {
  let fail = true;
  await page.route("**/api/v1/attendance/today?*", route => route.fulfill({ json: attendance(fail ? "UNKNOWN" : "NOT_SENT") }));
  await page.route("**/api/v1/attendance/makeups?*", route => fail ? route.fulfill({ status: 503, json: {} }) : route.fallback());
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const contacts = page.getByRole("region", { name: "연락할 학생" });
  const changes = page.getByRole("region", { name: "일정 변경" });
  await expect(contacts.getByRole("alert")).toContainText("연락할 학생을 확인하지 못했습니다.");
  await expect(changes.getByRole("alert")).toContainText("보강 일정을 확인하지 못했습니다.");
  await expect(contacts).not.toContainText("연락할 학생이 없습니다");
  await expect(changes).not.toContainText("예정된 보강이 없습니다");
  fail = false;
  await contacts.getByRole("button", { name: "출결 다시 불러오기" }).click();
  await expect(contacts.getByText("문자 발송 안 함", { exact: true })).toBeVisible();
  await expect(changes.getByRole("listitem")).toHaveCount(1);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 긴 학생명과 과정명이 인접 상태·번호와 겹치지 않고 키보드로 번호를 연다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.route("**/api/v1/attendance/today?*", route => route.fulfill({ json: attendance("FAILED") }));
    await page.goto("/dashboard");
    await loginAs(page, "관리자");
    const contacts = page.getByRole("region", { name: "연락할 학생" });
    const row = contacts.getByRole("listitem").first();
    await expect(row).toBeVisible();
    const [student, state, phone] = await row.locator(":scope > *").evaluateAll(elements => elements.map(element => {
      const { x, y, right, bottom } = element.getBoundingClientRect();
      return { x, y, right, bottom };
    }));
    expect(student.right).toBeLessThanOrEqual(state.x);
    if (viewport.width > 600) expect(state.right).toBeLessThanOrEqual(phone.x);
    else expect(phone.y).toBeGreaterThanOrEqual(Math.max(student.bottom, state.bottom));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const reveal = row.getByRole("button", { name: /보호자 번호 보기/ });
    expect((await reveal.boundingBox())!.height).toBeGreaterThanOrEqual(viewport.width > 1050 ? 40 : 44);
    await page.keyboard.press("Tab");
    await reveal.focus();
    await expect(reveal).toBeFocused();
    expect(await reveal.evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe("none");
    await page.keyboard.press("Enter");
    await expect(row.getByRole("link", { name: "010-0000-5678" })).toHaveAttribute("href", "tel:01000005678");
  });
}
