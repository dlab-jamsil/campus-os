import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { openStudentProfile } from "./support/student-profile";

test("강사 홈의 담당 학생 이름은 키보드로 프로필에 진입한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "Young 강사");
  const student = page.getByRole("link", { name: "샘플학생01", exact: true });
  await expect(student).toBeVisible();
  expect((await student.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await student.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/students\?student=4&view=profile/);
  await expect(page.getByRole("heading", { name: "샘플학생01", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "편집", exact: true })).toHaveCount(0);
});

test("출결 페이지를 이동해도 학생이 바뀌면 첫 페이지로 돌아온다", async ({ page }) => {
  const pages: number[] = [];
  await page.route("**/api/v1/students/4/attendance?*", route => {
    const index = Number(new URL(route.request().url()).searchParams.get("page"));
    pages.push(index);
    return route.fulfill({ json: { items: [{ attendanceId: 901 + index, sessionDate: index ? "2026-11-01" : "2026-12-05", courseName: "Python C1", instructorName: null, startsAt: "10:00:00", status: "PRESENT" }], page: index, size: 20, totalElements: 21, totalPages: 2 } });
  });
  await page.goto("/students?student=4&view=profile&tab=attendance");
  await loginAs(page, "관리자");
  const records = page.getByRole("region", { name: "출결 기록", exact: true });
  await records.getByRole("button", { name: "다음 페이지" }).click();
  await expect(records).toContainText("2026-11-01");
  await page.getByRole("button", { name: "학생 목록", exact: true }).click();
  await page.getByRole("button", { name: "학생 목록", exact: true }).click();
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await openStudentProfile(page);
  await page.getByRole("tab", { name: "출결", exact: true }).click();
  await expect(records).toContainText("2026-12-05");
  expect(pages).toContain(1);
  await expect(records.getByRole("button", { name: "이전 페이지" })).toBeDisabled();
});

test("프로필 탭은 URL에 유지되고 출결·수업노트와 관리자 링크 상태를 표시한다", async ({ page }) => {
  await page.route("**/api/v1/students/4/attendance?*", route => route.fulfill({ json: {
    items: [{ attendanceId: 901, sessionDate: "2026-12-05", courseName: "Python C1", instructorName: "Young", startsAt: "10:00:00", status: "PRESENT" }], page: 0, size: 20, totalElements: 1, totalPages: 1,
  } }));
  await page.route("**/api/v1/students/4/class-notes?*", route => route.fulfill({ json: {
    items: [{ noteId: 902, recordedAt: "2026-12-05T02:00:00Z", courseName: "Python C1", authorName: "Young", body: "반복문의 종료 조건을 스스로 설명했습니다." }], page: 0, size: 20, totalElements: 1, totalPages: 1,
  } }));
  await page.route("**/api/v1/parent-links?*", route => route.fulfill({ json: {
    items: [{ studentId: 4, studentName: "샘플학생01", link: { status: "ACTIVE", expiresAt: "2027-01-01T00:00:00Z", lastVerifiedAt: null } }], total: 1, page: 0, size: 100,
  } }));
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await openStudentProfile(page);
  await expect(page.getByLabel("보호자 링크")).toContainText("사용 가능");
  await page.getByRole("tab", { name: "출결", exact: true }).click();
  await expect(page.getByRole("region", { name: "출결 기록", exact: true })).toContainText("출석");
  await expect(page).toHaveURL(/tab=attendance/);
  await page.reload();
  await expect(page.getByRole("tab", { name: "출결", exact: true })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "기록·상담", exact: true }).click();
  await expect(page.getByRole("region", { name: "수업노트", exact: true })).toContainText("종료 조건");
  await page.getByRole("tab", { name: "포트폴리오", exact: true }).click();
  await expect(page.getByRole("button", { name: "대리 등록", exact: true })).toBeVisible();
});

test("출결 실패는 재시도로 복구하고 강사에게 보호자 링크를 요청하지 않는다", async ({ page }) => {
  let attempts = 0;
  let parentRequests = 0;
  page.on("request", request => { if (new URL(request.url()).pathname === "/api/v1/parent-links") parentRequests++; });
  await page.route("**/api/v1/students/4/attendance?*", route => {
    attempts++;
    return attempts === 1 ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } });
  });
  await page.goto("/students");
  await loginAs(page, "Young 강사");
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await openStudentProfile(page);
  await page.getByRole("tab", { name: "출결", exact: true }).click();
  const attendance = page.getByRole("region", { name: "출결 기록", exact: true });
  await attendance.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(attendance).toContainText("등록된 출결 기록이 없습니다.");
  expect(parentRequests).toBe(0);
  await expect(page.getByLabel("보호자 링크")).toHaveCount(0);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`프로필 ${viewport.width}px에서 탭과 요약이 화면 안에 배치된다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/students");
    await loginAs(page, "관리자");
    await page.getByRole("button", { name: "목록", exact: true }).click();
    await page.getByRole("row", { name: /샘플학생01/ }).click();
    await page.getByRole("link", { name: "프로필", exact: true }).click();
    const tabs = page.getByRole("tablist", { name: "학생 프로필 탭" });
    await expect(tabs.getByRole("tab")).toHaveCount(5);
    const boxes = await tabs.getByRole("tab").evaluateAll(elements => elements.map(element => ({ top: element.getBoundingClientRect().top, height: element.getBoundingClientRect().height })));
    expect(new Set(boxes.map(box => box.top)).size).toBe(1);
    expect(boxes.every(box => box.height >= 40)).toBe(true);
    await expect(page.getByLabel("학생 프로필 요약")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (process.env.PROFILE_REVIEW_CAPTURE) await page.screenshot({ path: `docs/reviews/490-student-profile/overview-${viewport.width}.png`, fullPage: true });
  });
}

for (const hasGuardian of [false, true]) {
  test(`좁은 프로필에서 긴 한국어 이름과 보호자 ${hasGuardian ? "연결" : "미연결"} 상태를 표시한다`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const name = "긴한국어이름을가진학생의프로필정보";
    await page.route("**/api/v1/students/4", route => route.fulfill({ json: {
      studentId: 4, name, birthDate: null, schoolName: "긴한국어학교이름을가진초등학교", grade: "초5", phone: null, email: null, address: null, memo: null, status: "ACTIVE",
      guardians: hasGuardian ? [{ relationId: 31, guardianId: 41, name: "긴한국어보호자이름이여러줄로표시되는경우", phone: "", contactMemo: null, relationship: "MOTHER", primary: true }] : [],
      activeEnrollments: [], progressSummaries: [], tabCounts: { attendance: 0, feedback: 0, operations: 0 },
    } }));
    await page.goto("/students?student=4&view=profile");
    await loginAs(page, "관리자");
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(page.getByLabel("학생 프로필 요약")).toContainText(hasGuardian ? "연락처 미등록" : "보호자 미연결");
    await page.getByRole("tab", { name: "기록·상담", exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}


test("목록 선택은 읽기 패널을 열고 프로필에서 뒤로 가면 선택을 유지한다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  const panel = page.getByRole("complementary", { name: "학생 읽기 패널" });
  await expect(panel).toBeVisible();
  await expect(page.getByRole("table", { name: "학생 목록", exact: true })).toBeVisible();
  await expect(panel.getByRole("tablist", { name: "학생 상세 영역" })).toBeVisible();
  const link = panel.getByRole("link", { name: "프로필", exact: true });
  await expect(link).toHaveCSS("text-decoration-line", "none");
  await expect(link).toHaveCSS("border-top-style", "solid");
  await expect(link).not.toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
  await link.click();
  await expect(page).toHaveURL(/student=4&view=profile/);
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("tablist", { name: "학생 프로필 탭" })).toBeVisible();
  await page.goBack();
  await expect(panel).toBeVisible();
  await expect(page.getByRole("row", { name: /샘플학생01/ })).toHaveAttribute("aria-selected", "true");
  await link.click();
  // 읽기 패널에도 같은 이름의 버튼이 있으므로 프로필 전환 완료를 기다린다.
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("tablist", { name: "학생 프로필 탭" })).toBeVisible();
  await page.getByRole("button", { name: "학생 목록", exact: true }).click();
  await expect(panel).toBeVisible();
  await expect(page).toHaveURL(/students\?student=4$/);
});

for (const path of ["/attendance", "/feedback?view=feedback"]) {
  test(`${path} 학생 이름에서 전체 프로필로 진입한다`, async ({ page }) => {
    await page.goto(path);
    await loginAs(page, "관리자");
    await page.getByRole("link", { name: "샘플학생01", exact: true }).first().click();
    await expect(page).toHaveURL(/student=4&view=profile/);
    await expect(page.getByRole("tablist", { name: "학생 프로필 탭" })).toBeVisible();
  });
}

for (const path of ["/attendance", "/feedback?view=feedback"]) {
  test(`${path} 학생 조회 권한이 없으면 프로필 링크를 노출하지 않는다`, async ({ page }) => {
    await installAuthMock(page, { capabilities: ["ATTENDANCE_MANAGE", "FEEDBACK_WRITE"] });
    await page.goto(path);
    await loginAs(page, "Young 강사");
    await expect(page.getByRole("heading", { name: path === "/attendance" ? "출결 및 보강" : "학기 피드백", exact: true }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "샘플학생01", exact: true })).toHaveCount(0);
    await expect(page.getByText("샘플학생01", { exact: true }).first()).toBeVisible();
  });
}
