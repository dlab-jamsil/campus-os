import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installMessageTargetRoster } from "./support/message-targets-fixture";

for (const width of [390, 768, 1280]) {
  test(`${width}px 같은 이름·학년 학생의 번호와 결석·보강 대상을 구별한다`, async ({ page }, info) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    const capture = async (screen: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath(`196-${screen}-${width}.png`), fullPage: true });
    };
    const { roster } = await installMessageTargetRoster(page, 3);
    roster[0].classIds = [61];
    Object.assign(roster[1], { name: roster[0].name, grade: roster[0].grade });
    await page.goto("/students");
    await loginAs(page, "관리자");
    await page.getByRole("button", { name: "목록", exact: true }).click();
    const search = page.getByLabel("학생 검색");
    await expect(search).toBeEditable();
    await expect(page.getByRole("row").filter({ hasText: "예시학생003" })).toBeVisible();
    const ready = page.waitForResponse(response => new URL(response.url()).searchParams.get("keyword") === roster[0].name);
    await search.fill(roster[0].name);
    await ready;
    await expect(page.getByText("검색 중", { exact: true })).toHaveCount(0);
    const first = /학생\s+#5000/;
    const second = /학생\s+#5001/;
    const row = page.getByRole("row").filter({ hasText: first });
    await expect(row).toBeVisible();
    const other = page.getByRole("row").filter({ hasText: second });
    await expect(other).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const box = (await row.boundingBox())!;
    expect((await other.boundingBox())!.y).toBeGreaterThanOrEqual(box.y + box.height - 1);
    await capture("directory");

    await page.goto("/messages");
    const target = page.getByRole("checkbox", { name: /예시학생001.*학생\s+#5001/ });
    await expect(page.getByRole("checkbox", { name: /예시학생001.*학생\s+#5000/ })).toBeVisible();
    await expect(target).toBeEnabled();
    await target.check();
    await expect(target).toBeChecked();
    await capture("messages");
    await page.getByRole("button", { name: "선택한 학생만 보기" }).click();
    await expect(target).toBeChecked();

    const students = [5000, 5001].map(id => ({
      studentId: id, studentName: roster[0].name, grade: "초5", courseName: "수학", enrollmentId: id, version: 0,
    }));
    const paging = { page: 0, size: 100, totalElements: 2, totalPages: 1 };
    await page.route("**/api/v1/attendance/today?*", route => route.fulfill({ json: {
      ...paging, date: new URL(route.request().url()).searchParams.get("date"),
      items: students.map(student => ({ ...student, attendanceId: null, sessionId: 10, courseId: 1, instructorId: 2,
        instructorName: "강사", scheduledAt: "10:00:00", checkedAt: null, status: "NOT_ARRIVED", inputSource: null,
        guardianRelationship: null, guardianName: null, guardianPhone: null, smsStatus: "NOT_SENT" })),
      summary: { totalCount: 2, checkedCount: 0, lateCount: 0, notArrivedCount: 2, absentCount: 0, smsAttentionCount: 0 },
    } }));
    await page.route("**/api/v1/attendance/makeups?*", route => route.fulfill({ json: {
      ...paging, items: [...students].reverse().map(student => ({ ...student, id: student.studentId, attendanceId: student.studentId,
        absentDate: "2026-08-20", absenceReason: null, assignedAccountId: null, assignedAccountName: null,
        replacementCourseId: null, replacementCourseName: null, scheduledAt: null, status: "REQUESTED", noticeStatus: "NOT_SENT" })),
      summary: { requestedCount: 2, scheduledCount: 0, completedCount: 0 },
    } }));
    await page.goto("/attendance");
    const group = page.getByRole("group", { name: /예시학생001 · 초5 · 학생\s+#5001 출결 상태/ });
    await expect(group).toBeVisible();
    await capture("attendance");
    await group.getByRole("button", { name: "결석" }).click();
    await expect(page.getByText(/예시학생001 · 초5 · 학생\s+#5001.*결석으로 기록할까요/)).toBeVisible();
    await capture("absence");
    await page.goto("/attendance?view=makeup");
    const actions = page.getByRole("button", { name: /보강 일정 등록/ });
    await expect(actions.first()).toHaveAccessibleName(/예시학생001 · 초5 · 학생\s+#5001 보강 일정 등록/);
    await expect(actions.nth(1)).toHaveAccessibleName(/학생\s+#5000 보강 일정 등록/);
    await capture("makeup");
  });
}

test("구별용 전체 명단만 실패하면 학생 목록은 유지하고 다음 검색에서 번호를 복구한다", async ({ page }) => {
  const { roster } = await installMessageTargetRoster(page, 21);
  Object.assign(roster[20], { name: roster[0].name, grade: roster[0].grade });
  let fail = true;
  await page.route("**/api/v1/students?*", route => {
    if (fail && new URL(route.request().url()).searchParams.get("size") === "100") {
      return route.fulfill({ status: 500, json: {} });
    }
    return route.fallback();
  });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  const row = page.getByRole("row").filter({ hasText: roster[0].name });
  await expect(row).toBeVisible();
  await expect(row).not.toContainText(/학생\s+#/);
  fail = false;
  await page.getByLabel("학생 검색").fill(roster[0].name);
  await expect(row).toContainText(/학생\s+#5000/);
});

for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
  for (const role of ["관리자", "Young 강사"] as const) {
    test(`${width}px ${role}가 학생 상세와 프로필에서 같은 번호를 대조한다`, async ({ page }, info) => {
      await page.setViewportSize({ width, height });
      await page.goto("/students?student=4");
      await loginAs(page, role);
      const header = page.locator("header").filter({ has: page.getByRole("heading", { name: "샘플학생01", exact: true }) });
      for (const view of ["detail", "profile"]) {
        if (view === "profile") {
          await page.getByRole("link", { name: "프로필", exact: true }).click();
          await expect(page.getByRole("tablist", { name: "학생 프로필 탭" })).toBeVisible();
        }
        await expect(header).toContainText(/학생\s+#4\b/);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await page.screenshot({ path: info.outputPath(`196-${role === "관리자" ? "admin" : "teacher"}-${view}-${width}.png`) });
      }
    });
  }
}
