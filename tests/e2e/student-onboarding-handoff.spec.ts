import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("학생 등록 뒤 실패한 개별 발급만 재시도하고 로그인 안내를 전달한다", async ({ page, context }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  let issued = false;
  let issueCalls = 0;
  let registered = false;
  await page.route("**/api/v1/students", async (route) => {
    if (route.request().method() === "POST") { registered = true; await route.fallback(); }
    else if (registered) await route.fulfill({ status: 503, json: {} });
    else await route.fallback();
  });
  await page.route("**/api/v1/accounts/students/by-student/99", (route) => route.fulfill({ json: {
    accountId: 399, studentId: 99, studentName: "신규학생", grade: "초5", loginId: "student-99",
    status: issued ? "ACTIVE" : "ISSUANCE_PENDING", lastLoginAt: null, instructorName: "Young", version: issued ? 1 : 0,
  } }));
  await page.route("**/api/v1/accounts/students/399/issue", async (route) => {
    issueCalls += 1;
    expect(route.request().postDataJSON()).toEqual({ version: 0 });
    if (issueCalls === 1) return route.fulfill({ status: 503, json: {} });
    issued = true;
    return route.fulfill({ json: { accountId: 399, studentId: 99, loginId: "student-99", temporaryPassword: "Issued12345", status: "ACTIVE", version: 1 } });
  });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "학생 등록", exact: true }).click();
  const registration = page.getByRole("dialog", { name: "학생 등록" });
  await registration.getByLabel("학생명").fill("신규학생");
  await registration.getByLabel("학년", { exact: true }).selectOption("초5");
  await registration.getByLabel("최초 반", { exact: true }).selectOption("46007");
  await registration.getByLabel("대표 보호자 연락처").fill("010-0000-3333");
  await registration.getByRole("button", { name: "등록", exact: true }).click();
  const handoff = page.getByRole("region", { name: "학생 로그인 계정" });
  await expect(handoff.getByRole("heading", { name: "등록 완료 · 계정 전달" })).toBeVisible();
  await handoff.getByRole("button", { name: "계정 발급", exact: true }).click();
  await expect(handoff.getByRole("alert")).toContainText("계정 발급 결과를 확인하지 못했습니다");
  await handoff.getByRole("button", { name: "계정 상태 다시 확인" }).click();
  await handoff.getByRole("button", { name: "계정 발급", exact: true }).click();
  const secret = page.getByRole("dialog", { name: "1개 계정을 발급했습니다" });
  await expect(secret.getByLabel("student-99 임시 비밀번호")).toHaveText("Issued12345");
  for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await expect(secret.getByRole("button", { name: "student-99 로그인 안내 복사" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/student-handoff-${viewport.width}.png` });
  }
  await secret.getByRole("button", { name: "student-99 로그인 안내 복사" }).click();
  await expect(secret.getByRole("status")).toContainText("로그인 안내를 복사했습니다");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("첫 로그인에서 비밀번호를 변경한 뒤");
  await secret.getByRole("button", { name: "확인 후 닫기" }).click();
  await page.reload();
  await expect(handoff).toContainText("사용 중");
  await expect(handoff.getByRole("button", { name: "계정 발급", exact: true })).toHaveCount(0);
  await expect(page.getByText("Issued12345", { exact: true })).toHaveCount(0);
  expect(issueCalls).toBe(2);
  expect(mock.getStudentMutations().filter((item) => item.path === "/api/v1/students")).toHaveLength(1);
});

test("계정 변경 이력은 요청할 때만 읽고 수행자와 변경 내역을 표시한다", async ({ page }) => {
  let historyCalls = 0;
  await page.route("**/api/v1/managed-accounts/history?*", async (route) => {
    historyCalls += 1;
    return route.fulfill({ json: { items: [{ id: 991, accountId: 401, changedById: 1, changedByName: "캠퍼스 관리자", action: "LOGIN_ID_CHANGED", previousLoginId: "before-student", loginId: "after-student", createdAt: "2026-09-19T01:00:00Z" }], page: 0, size: 20, totalElements: 1, totalPages: 1 } });
  });
  await page.goto("/accounts");
  await loginAs(page, "관리자");
  expect(historyCalls).toBe(0);
  await page.getByRole("button", { name: "변경 이력 보기" }).click();
  const history = page.getByRole("region", { name: "계정 변경 이력" });
  await expect(history).toContainText("before-student → after-student");
  await expect(history).toContainText("처리자 캠퍼스 관리자");
  expect(historyCalls).toBe(1);
  for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/account-history-${viewport.width}.png` });
  }
  await page.getByRole("button", { name: "계정 목록으로 돌아가기" }).click();
  await expect(history).toHaveCount(0);
});

for (const delegated of [false, true]) {
  test(`강사의 담당 학생 계정 생성 권한 ${delegated ? "있음" : "없음"}`, async ({ page }) => {
    await page.unroute("**/api/v1/**");
    await installAuthMock(page, { capabilities: ["ATTENDANCE_MANAGE", "STUDENT_RECORDS", "FEEDBACK_WRITE", ...(delegated ? ["STUDENT_ACCOUNT_CREATE" as const] : [])] });
    let created = false;
    const calls: string[] = [];
    await page.route("**/api/v1/accounts/students/**", route => {
      const request = route.request();
      const path = new URL(request.url()).pathname.split("/students/")[1];
      calls.push(request.method() + " " + path);
      if (path === "by-student/4/creation-available") return route.fulfill({ contentType: "application/json", body: JSON.stringify(!created) });
      if (path === "by-student/4" && request.method() === "POST") {
        expect(request.postDataJSON()).toEqual({ loginId: "student-4" });
        created = true;
        return route.fulfill({ status: 201, json: { accountId: 902, studentId: 4, loginId: "student-4", temporaryPassword: "NewStudent123", status: "ACTIVE", version: 0 } });
      }
      return route.fulfill({ status: 403 });
    });
    await page.goto("/students"); await loginAs(page, "Young 강사");
    await page.getByRole("row", { name: /샘플학생01/ }).click();
    const panel = page.getByRole("region", { name: "학생 로그인 계정" });
    if (delegated) {
      await panel.getByRole("button", { name: "학생 계정 만들기" }).click();
      const form = page.getByRole("dialog", { name: "학생 계정 만들기" });
      await form.getByLabel("로그인 아이디").fill("Student-4");
      await form.getByRole("button", { name: "학생 계정 만들기" }).click();
      const secret = page.getByRole("dialog", { name: "1개 계정을 발급했습니다" });
      await expect(secret.getByLabel("student-4 임시 비밀번호")).toHaveText("NewStudent123");
      await expect(secret).toContainText("재발급은 관리자에게 요청해 주세요.");
      await secret.getByRole("button", { name: "확인 후 닫기" }).click();
    }
    await expect(panel).toHaveCount(0);
    expect(calls).toEqual(delegated ? ["GET by-student/4/creation-available", "POST by-student/4", "GET by-student/4/creation-available"] : []);
  });
}

for (const width of [390, 1280]) test(`학생 상세에서 계정을 수정하고 같은 학생의 변경된 아이디를 확인한다 (${width})`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  const account = { accountId: 404, studentId: 4, studentName: "샘플학생01", grade: "초5", loginId: "student-4",
    status: "ACTIVE", lastLoginAt: null, instructorName: "Young", version: 0 };
  await page.route("**/api/v1/accounts/students/by-student/4", route => route.fulfill({ json: account }));
  await page.route("**/api/v1/accounts/students/404", route => {
    expect(route.request().method()).toBe("PUT");
    account.loginId = route.request().postDataJSON().loginId;
    account.version++;
    return route.fulfill({ json: account });
  });
  await page.goto("/students?student=4");
  await loginAs(page, "관리자");
  const panel = page.getByRole("region", { name: "학생 로그인 계정" });
  await expect(panel).toContainText("student-4");
  const guardian = await page.getByRole("region", { name: "대표 보호자 정보" }).boundingBox();
  const accountBox = await panel.boundingBox();
  const courses = await page.getByRole("heading", { name: "현재 수강" }).boundingBox();
  expect(accountBox!.y).toBeGreaterThanOrEqual(guardian!.y + guardian!.height);
  expect(courses!.y).toBeGreaterThanOrEqual(accountBox!.y + accountBox!.height);
  const manage = panel.getByRole("button", { name: "계정 관리" });
  await expect(page.getByText("CONSULTATION", { exact: true })).toHaveCount(0);
  await panel.scrollIntoViewIfNeeded();
  await expect(manage).toBeInViewport({ ratio: 0.99 });
  await page.screenshot({ path: info.outputPath("student-panel.png") });
  await manage.click();
  const dialog = page.getByRole("dialog", { name: "샘플학생01" });
  await dialog.getByLabel("로그인 아이디").fill("student-new");
  await dialog.getByRole("button", { name: "저장", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(panel).toContainText("student-new");
  expect(account.version).toBe(1);
});
