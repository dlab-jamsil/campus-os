import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const width of [390, 768, 1280]) {
  test("하원 시각과 알림 재시도 " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : 844 });
    let writes = 0;
    let retries = 0;
    let polls = 0;
    await page.route("**/api/v1/attendance/today**", route => {
      const item = {
        attendanceId: 46010, enrollmentId: 46008, sessionId: 46009, studentId: 4, studentName: "샘플학생03",
        grade: "초5", courseId: 46001, courseName: "Python C1", instructorId: 2, instructorName: "Young",
        scheduledAt: "10:00:00", checkedAt: "2026-08-22T01:01:00Z", status: "LATE", guardianRelationship: null,
        guardianName: null, guardianPhone: null, smsStatus: "NOT_SENT", version: 1 + writes, inputSource: "KIOSK",
        canCheckout: !writes, checkedOutAt: writes ? "2026-08-22T03:15:00Z" : null,
        attendanceNotice: { kind: "LATE", status: "UNKNOWN" },
        departureNotice: writes ? { kind: "DEPARTURE", status: retries ? (++polls === 1 ? "PENDING" : "SENT") : "FAILED", deliveryId: retries ? null : 91 } : null,
      };
      return route.fulfill({ json: { date: new URL(route.request().url()).searchParams.get("date"), items: [item],
        summary: { totalCount: 1, checkedCount: 1, lateCount: 1, absentCount: 0, notArrivedCount: 0, smsAttentionCount: 1 },
        page: 0, size: 100, totalElements: 1, totalPages: 1 } });
    });
    await page.route("**/api/v1/attendance/enrollments/46008/sessions/46009/checkout", route => {
      expect(route.request().method()).toBe("PUT");
      expect(route.request().postDataJSON()).toEqual({ version: 1 });
      writes++;
      return route.fulfill({ json: {} });
    });
    await page.route("**/api/v1/messages/deliveries/91/retry", route => {
      retries++;
      return route.fulfill({ json: { id: 91, status: "PENDING", maskedPhone: "***", content: "하원", retryable: false, attemptCount: 1, version: 1 } });
    });
    await page.goto("/attendance");
    await loginAs(page, "관리자");
    const checkout = page.getByRole("button", { name: "샘플학생03 하원 처리" });
    await expect(checkout).toBeVisible();
    const box = (await checkout.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await checkout.click();
    expect(writes).toBe(0);
    await page.getByRole("button", { name: "하원 처리", exact: true }).click();
    await expect(page.getByText("하원 12:15")).toBeVisible();
    await expect(checkout).toHaveCount(0);
    const detail = page.getByRole("button", { name: "샘플학생03 자세히 보기" });
    if (await detail.isVisible()) await detail.click();
    await expect(page.getByText("지각 결과 미확정").filter({ visible: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /다시 보내기/ })).toHaveCount(1);
    await page.getByRole("button", { name: "샘플학생03 하원 다시 보내기" }).click();
    await page.getByRole("button", { name: "다시 보내기", exact: true }).click();
    await expect(page.getByText("하원 12:15")).toBeVisible();
    if (width === 390) await detail.click();
    await expect(page.getByText("하원 대기").filter({ visible: true })).toBeVisible();
    await expect(page.getByText("하원 발송 완료").filter({ visible: true })).toBeVisible({ timeout: 10000 });
    expect([writes, retries]).toEqual([1, 1]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("하원 후 명단 조회 도중 다른 학생의 출석 저장이 끝나도 최신 명단을 표시한다", async ({ page }) => {
  let checkedOut = false;
  let present = false;
  let releaseSave!: () => void;
  let releaseOlderRead!: () => void;
  const saveGate = new Promise<void>(resolve => { releaseSave = resolve; });
  const readGate = new Promise<void>(resolve => { releaseOlderRead = resolve; });
  const common = {
    sessionId: 9001, grade: "초5", courseId: 46001, courseName: "Python C1", instructorId: 2, instructorName: "Young",
    scheduledAt: "10:00:00", guardianRelationship: null, guardianName: null, guardianPhone: null, smsStatus: "NOT_SENT",
  };
  const checkedAt = "2026-08-22T01:01:00Z";
  await page.route("**/api/v1/attendance/today**", async route => {
    const json = {
      date: new URL(route.request().url()).searchParams.get("date"),
      items: [
        { ...common, enrollmentId: 7001, studentId: 1, studentName: "학생A", status: "PRESENT", attendanceId: 8001,
          version: checkedOut ? 2 : 1, checkedAt, inputSource: "OPERATOR", canCheckout: !checkedOut, checkedOutAt: checkedOut ? "2026-08-22T03:15:00Z" : null },
        { ...common, enrollmentId: 7002, studentId: 2, studentName: "학생B", status: present ? "PRESENT" : "NOT_ARRIVED",
          attendanceId: present ? 8002 : null, version: present ? 1 : 0, checkedAt: present ? checkedAt : null, inputSource: present ? "OPERATOR" : null },
      ],
      summary: { totalCount: 2, checkedCount: present ? 2 : 1, lateCount: 0, absentCount: 0, notArrivedCount: present ? 0 : 1, smsAttentionCount: 0 },
      page: 0, size: 100, totalElements: 2, totalPages: 1,
    };
    if (checkedOut && !present) {
      releaseSave();
      await readGate;
    } else if (present) {
      releaseOlderRead();
    }
    await route.fulfill({ json });
  });
  await page.route("**/api/v1/attendance/enrollments/7002/sessions/9001", async route => {
    await saveGate;
    present = true;
    await route.fulfill({ json: { id: 8002, enrollmentId: 7002, classSessionId: 9001, version: 1,
      status: "PRESENT", checkedAt, inputSource: "OPERATOR", modifiedByName: "관리자" } });
  });
  await page.route("**/api/v1/attendance/enrollments/7001/sessions/9001/checkout", route => {
    checkedOut = true;
    return route.fulfill({ json: {} });
  });
  await page.goto("/attendance");
  await loginAs(page, "관리자");
  const attendance = page.getByRole("group", { name: "학생B 출결 상태" }).getByRole("button", { name: "출석" });
  await attendance.click();
  await expect(attendance).toBeDisabled();
  await page.getByRole("button", { name: "학생A 하원 처리" }).click();
  await page.getByRole("button", { name: "하원 처리", exact: true }).click();
  await expect(page.getByText("하원 12:15")).toBeVisible();
  await expect(attendance).toHaveAttribute("aria-pressed", "true");
  await expect(attendance).toBeEnabled();
});
