import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installMessageTargetRoster } from "./support/message-targets-fixture";

for (const width of [390, 768, 1280]) {
  test(`${width}px 같은 이름·학년 학생의 반과 결석·보강 대상을 구별한다`, async ({ page }, info) => {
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
    await page.getByLabel("학생 검색").fill(roster[0].name);
    const first = "예시학생001 (토요 파이썬)";
    const second = "예시학생001 (수요 스크래치)";
    const row = page.getByRole("row").filter({ hasText: first });
    await expect(row).toBeVisible();
    const other = page.getByRole("row").filter({ hasText: second });
    await expect(other).toBeVisible();
    const box = (await row.boundingBox())!;
    expect((await other.boundingBox())!.y).toBeGreaterThanOrEqual(box.y + box.height - 1);
    await capture("directory");

    await page.goto("/messages");
    const target = page.getByRole("checkbox", { name: /예시학생001.*수요 스크래치/ });
    await expect(page.getByRole("checkbox", { name: /예시학생001.*토요 파이썬/ })).toBeVisible();
    await target.check();
    await capture("messages");
    await page.getByRole("button", { name: "선택한 학생만 보기" }).click();
    await expect(target).toBeChecked();

    const students = [1, 2].map(id => ({
      studentId: id, studentName: "가상학생", grade: "초5", courseName: "수학", enrollmentId: id, version: 0,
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
      ...paging, items: students.map(student => ({ ...student, id: student.studentId, attendanceId: student.studentId,
        absentDate: "2026-08-20", absenceReason: null, assignedAccountId: null, assignedAccountName: null,
        replacementCourseId: null, replacementCourseName: null, scheduledAt: null, status: "REQUESTED", noticeStatus: "NOT_SENT" })),
      summary: { requestedCount: 2, scheduledCount: 0, completedCount: 0 },
    } }));
    await page.goto("/attendance");
    const group = page.getByRole("group", { name: /동명이인 2번.*출결 상태/ });
    await expect(group).toBeVisible();
    await capture("attendance");
    await group.getByRole("button", { name: "결석" }).click();
    await expect(page.getByText(/동명이인 2번.*결석으로 기록할까요/)).toBeVisible();
    await capture("absence");
    await page.goto("/attendance?view=makeup");
    for (const number of [1, 2]) {
      await expect(page.getByRole("button", { name: new RegExp(`동명이인 ${number}번.*보강 일정 등록`) })).toBeVisible();
    }
    await capture("makeup");
  });
}
