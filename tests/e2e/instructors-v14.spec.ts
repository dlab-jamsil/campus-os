import { expect, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`강사 선택·읽기·편집과 인접 정렬 ${viewport.width}`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    const detailRequests: string[] = [];
    page.on("request", (request) => {
      if (/instructors\/\d+\/(profile|class-candidates)$/.test(request.url())) detailRequests.push(request.url());
    });
    await page.goto("/instructors");
    await loginAs(page, "관리자");
    const row = page.getByRole("button", { name: /Young.*young/ });
    await expect(row).toBeVisible();
    expect(detailRequests).toEqual([]);
    await row.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/instructor=2/);
    await expect(row).toHaveAttribute("aria-current", "true");
    await expect(page.getByText(/(?:계정 )?ID \d+/)).toHaveCount(0);
    await expect(page.getByText("010-1234-5678", { exact: true })).toBeVisible();
    expect(detailRequests).toHaveLength(2);
    await expect(page.getByRole("checkbox")).toHaveCount(3);
    await expect(page.getByText(/담당 수업 출결, 담당 학생 기록, 보호자 피드백/)).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /담당 수업 출결|담당 학생 기록|보호자 피드백/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "강사 추가" })).toHaveText("강사 추가");
    const list = page.getByRole("article", { name: "강사 목록", exact: true });
    const count = await list.getByRole("button").count();
    await expect(page.getByText(`전체 강사 ${count}명`, { exact: true })).toBeVisible();
    const permission = page.locator("article").filter({ has: page.getByRole("checkbox", { name: "학생 계정 생성" }) });
    const [left, right] = await Promise.all([list.boundingBox(), permission.boundingBox()]);
    expect(left).not.toBeNull(); expect(right).not.toBeNull();
    if (viewport.width === 1280) {
      expect(Math.abs(left!.y - right!.y)).toBeLessThanOrEqual(1);
      expect(right!.x).toBeGreaterThan(left!.x + left!.width);
    } else {
      expect(right!.y).toBeGreaterThanOrEqual(left!.y + left!.height);
      expect(Math.abs(left!.x - right!.x)).toBeLessThanOrEqual(1);
    }
    await page.screenshot({ path: testInfo.outputPath(`instructors-${viewport.width}.png`), fullPage: true });
    await page.getByRole("button", { name: "프로필 편집" }).click();
    await page.getByLabel("전화번호").fill("010-0000-0000");
    await page.getByRole("button", { name: "프로필 취소" }).click();
    await expect(page.getByText("010-1234-5678", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "프로필 편집" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath(`instructors-edit-${viewport.width}.png`), fullPage: true });
    await page.goBack();
    await expect(page.getByRole("heading", { name: "강사를 선택하세요" })).toBeVisible();
    await page.goForward();
    await expect(page.getByRole("button", { name: "프로필 편집" })).toBeVisible();
    await page.reload();
    await expect(page.getByText("010-1234-5678", { exact: true })).toBeVisible();
  });
}

test("실패한 프로필 저장은 초안을 유지하고 담당 반 저장은 초안을 지우지 않는다", async ({ page }) => {
  await page.goto("/instructors?instructor=2"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "프로필 편집" }).click();
  await page.getByLabel("전화번호").fill("010-0000-0000");
  await page.route("**/accounts/instructors/2/profile", (route) => route.request().method() === "PUT"
    ? route.fulfill({ status: 409, json: { code: "VERSION_CONFLICT" } }) : route.fallback());
  await page.getByRole("button", { name: "프로필 저장" }).click();
  await expect(page.getByRole("button", { name: "프로필 저장" })).toBeEnabled();
  await expect(page.getByLabel("전화번호")).toHaveValue("010-0000-0000");
  await page.getByRole("button", { name: "담당 반 편집" }).click();
  await page.getByRole("checkbox", { name: /화요 파이썬/ }).check();
  await page.getByRole("button", { name: "담당 반 저장" }).click();
  await expect(page.getByRole("button", { name: "담당 반 편집" })).toBeVisible();
  await expect(page.getByLabel("전화번호")).toHaveValue("010-0000-0000");
});

test("빈 목록과 잘못된 선택은 상세 API 없이 안내한다", async ({ page }) => {
  const detailRequests: string[] = [];
  page.on("request", (request) => { if (/instructors\/999\//.test(request.url())) detailRequests.push(request.url()); });
  await page.route("**/accounts/instructors", (route) => route.fulfill({ json: [] }));
  await page.goto("/instructors?instructor=999"); await loginAs(page, "관리자");
  await expect(page.getByText("등록된 강사가 없습니다. 강사를 추가해 계정을 발급하세요.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "강사를 찾을 수 없습니다" })).toBeVisible();
  expect(detailRequests).toEqual([]);
});

for (const role of ["강사", "학생", "직원"]) {
  test(`${role}의 강사 관리 직접 URL은 기본 화면으로 이동한다`, async ({ page }) => {
    await page.goto("/instructors?instructor=2"); await loginWithCredentials(page, role === "강사" ? "young" : role === "학생" ? "sample-student" : "staff");
    await expect(page).not.toHaveURL(/\/instructors/);
    await expect(page.getByRole("button", { name: "강사 추가", exact: true })).toHaveCount(0);
  });
}

test("목록 조회 오류 재시도와 긴 이름·아이디는 모바일에서도 표시된다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let failed = false;
  await page.route("**/accounts/instructors", (route) => {
    if (!failed) { failed = true; return route.fulfill({ status: 503, json: { code: "SERVICE_UNAVAILABLE" } }); }
    return route.fulfill({ json: [{ id: 2, campusId: 1, loginId: "long.instructor.account.identifier.for.mobile", displayName: "긴이름을사용하는토요일전담강사김선생님", role: "INSTRUCTOR", status: "ACTIVE", capabilities: ["STUDENT_RECORDS"], studentId: null, active: true, locked: false, temporaryPassword: false, version: 0 }] });
  });
  await page.goto("/instructors"); await loginAs(page, "관리자");
  await expect(page.getByRole("alert").first()).toBeVisible();
  await page.getByRole("button", { name: "다시 불러오기" }).click();
  await page.getByRole("button", { name: /긴이름을사용하는토요일전담강사김선생님/ }).click();
  await expect(page.getByRole("button", { name: "프로필 편집" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
