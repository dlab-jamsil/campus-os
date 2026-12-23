import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const mode of ["single", "batch", "refresh-failure"] as const) {
  test(`${mode}: 오래된 선택이 키오스크 체크인을 덮어쓰지 않고 재선택한다`, async ({ page }, info) => {
    let conflicted = false;
    let saved = false;
    const writes: unknown[] = [];
    await page.route("**/api/v1/attendance/today**", async route => {
      if (conflicted && mode === "refresh-failure") return route.fulfill({ status: 503, json: { message: "조회 실패" } });
      const item = { attendanceId: conflicted ? 46010 : null, enrollmentId: 46008, sessionId: 46009, studentId: 4, studentName: "샘플학생01", grade: "초5", courseId: 46001, courseName: "Python C1", instructorId: 2, instructorName: "Young", scheduledAt: "10:00:00", checkedAt: conflicted ? "2026-08-22T01:01:00Z" : null, status: saved ? "LATE" : conflicted ? "PRESENT" : "NOT_ARRIVED", guardianRelationship: null, guardianName: null, guardianPhone: null, smsStatus: "NOT_SENT", version: saved ? 2 : conflicted ? 1 : 0, inputSource: saved ? "OPERATOR" : conflicted ? "KIOSK" : null };
      await route.fulfill({ json: { date: new URL(route.request().url()).searchParams.get("date"), items: [item, { ...item, attendanceId: null, enrollmentId: 46018, studentId: 14, studentName: "경합 없는 학생", status: "NOT_ARRIVED", checkedAt: null, inputSource: null, version: 0 }], summary: { totalCount: 2, checkedCount: conflicted ? 1 : 0, lateCount: saved ? 1 : 0, notArrivedCount: conflicted ? 1 : 2, absentCount: 0, smsAttentionCount: 0 }, page: 0, size: 100, totalElements: 2, totalPages: 1 } });
    });
    await page.route(mode === "single" ? "**/api/v1/attendance/enrollments/*/sessions/*" : "**/api/v1/attendance/batch", async route => {
      const body = route.request().postDataJSON();
      writes.push(body);
      if (!conflicted) {
        conflicted = true;
        return route.fulfill({ status: 409, json: { status: 409, code: "ATTENDANCE_VERSION_CONFLICT", message: "출결이 변경되었습니다.", current: [{ enrollmentId: 46018, sessionId: 46009, status: "NOT_ARRIVED", checkedAt: null, inputSource: null, version: 0 }, { enrollmentId: 46008, sessionId: 46009, status: "PRESENT", checkedAt: "2026-08-22T01:01:00Z", inputSource: "KIOSK", version: 1 }] } });
      }
      saved = true;
      const result = { id: 46010, enrollmentId: 46008, classSessionId: 46009, status: "LATE", checkedAt: "2026-08-22T01:01:00Z", modifiedByName: "관리자", inputSource: "OPERATOR", version: 2 };
      return route.fulfill({ json: mode === "single" ? result : { items: [result], changedCount: 1, unchangedCount: 0 } });
    });
    await page.goto("/attendance");
    await loginAs(page, "관리자");
    const selection = page.getByLabel("샘플학생01 선택", { exact: true });
    const status = page.getByRole("group", { name: "샘플학생01 출결 상태" });
    const bulk = page.getByRole("region", { name: "선택한 학생 출결 변경" });
    await selection.check();
    if (mode !== "single") await page.getByLabel("경합 없는 학생 선택", { exact: true }).check();
    await (mode === "single" ? status : bulk).getByRole("button", { name: "지각", exact: true }).click();
    await expect(page.getByText("출결 정보가 바뀌었습니다. 현재 명단을 확인한 뒤 다시 선택해 주세요.", { exact: true })).toBeVisible();
    expect(writes).toHaveLength(1);
    expect(writes[0]).toEqual(mode === "single" ? { status: "LATE", expectedVersion: 0 } : { status: "LATE", items: [{ enrollmentId: 46008, sessionId: 46009, expectedVersion: 0 }, { enrollmentId: 46018, sessionId: 46009, expectedVersion: 0 }] });
    await expect(bulk).toHaveCount(0);
    if (mode === "refresh-failure") {
      await expect(page.getByText("출결을 불러오지 못했습니다.", { exact: true })).toBeVisible();
      await expect(status).toHaveCount(0);
      return;
    }
    await expect(selection).not.toBeChecked();
    await expect(status.getByRole("button", { name: "출석", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("group", { name: "경합 없는 학생 출결 상태" }).getByRole("button", { name: "미도착", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("키오스크", { exact: true }).first()).toBeVisible();
    await page.screenshot({ path: info.outputPath(`${mode}-conflict.png`), fullPage: true });
    if (mode === "batch") await selection.check();
    await (mode === "single" ? status : bulk).getByRole("button", { name: "지각", exact: true }).click();
    await expect(status.getByRole("button", { name: "지각", exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(writes).toHaveLength(2);
    expect(writes[1]).toEqual(mode === "single" ? { status: "LATE", expectedVersion: 1 } : { status: "LATE", items: [{ enrollmentId: 46008, sessionId: 46009, expectedVersion: 1 }] });
  });
}

for (const width of [1280, 390]) test(`${width}px 없는 입력 출처와 모르는 입력 출처를 읽을 수 있는 문구로 구분한다`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.route("**/api/v1/attendance/today**", async route => {
    const row = { attendanceId: null, enrollmentId: 46008, sessionId: 46009, studentId: 4, studentName: "샘플학생01", grade: "초5", courseId: 46001, courseName: "Python C1", instructorId: 2, instructorName: "Young", scheduledAt: "10:00:00", checkedAt: null, status: "NOT_ARRIVED", guardianRelationship: null, guardianName: null, guardianPhone: null, smsStatus: "NOT_SENT", version: 0 };
    await route.fulfill({ json: { date: new URL(route.request().url()).searchParams.get("date"), items: [row, { ...row, enrollmentId: 46018, studentId: 14, studentName: "새 입력 경로 학생", inputSource: "NEW_SOURCE" }], summary: { totalCount: 2, checkedCount: 0, lateCount: 0, notArrivedCount: 2, absentCount: 0, smsAttentionCount: 0 }, page: 0, size: 100, totalElements: 2, totalPages: 1 } });
  });
  await page.goto("/attendance");
  await loginAs(page, "관리자");
  if (width === 390) await page.getByRole("button", { name: "샘플학생01 자세히 보기" }).click();
  await expect(page.getByText("기록 없음", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  if (width === 390) await page.getByRole("button", { name: "새 입력 경로 학생 자세히 보기" }).click();
  await expect(page.getByText("확인 필요", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/UNKNOWN|NEW_SOURCE/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await page.screenshot({ path: info.outputPath(`input-source-${width}.png`), fullPage: true });
});
