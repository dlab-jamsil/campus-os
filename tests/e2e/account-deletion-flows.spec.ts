import type { Page } from "@playwright/test";
import { test, expect, loginAs, expectDialogFitsViewport } from "./support/core-flow-fixture";

async function deletionApi(page: Page, role: "student" | "teacher" | "admin", failure = 0) {
  let deleted = false; let calls = 0;
  const student = { accountId: 901, studentId: 4, studentName: "삭제 확인 대상", grade: "초5", loginId: "target-login", status: "ACTIVE", version: 3, lastLoginAt: null, instructorName: "Young" };
  const managed = { id: 901, campusId: 1, displayName: "삭제 확인 대상", loginId: "target-login", role: role === "teacher" ? "INSTRUCTOR" : "ADMIN", status: "ACTIVE", capabilities: [], studentId: null, active: true, locked: false, temporaryPassword: false, version: 3 };
  await page.route("**/api/v1/accounts/students?*", route => route.fulfill({ json: { items: deleted ? [] : [student], page: 0, size: 20, totalElements: deleted ? 0 : 1, totalPages: deleted ? 0 : 1 } }));
  await page.route("**/api/v1/managed-accounts", route => route.fulfill({ json: deleted ? [] : [managed] }));
  await page.route("**/api/v1/accounts/901", route => {
    expect(route.request().method()).toBe("DELETE"); expect(route.request().postDataJSON()).toEqual({ version: 3 }); calls += 1;
    if (failure && calls === 1) return route.fulfill({ status: failure, json: { code: failure === 409 ? "ACCOUNT_VERSION_CONFLICT" : "SERVER_ERROR" } });
    deleted = true; return route.fulfill({ status: 204, body: "" });
  });
  await page.goto("/accounts"); await loginAs(page, "관리자"); await page.goto(`/accounts?role=${role}`);
  await page.getByRole("button", { name: "삭제 확인 대상 계정 관리" }).click();
  return { calls: () => calls };
}

for (const role of ["student", "teacher", "admin"] as const) {
  test(`${role} 계정 삭제는 대상을 확인하고 취소 시 유지하며 성공 후 목록에서 제거한다`, async ({ page }) => {
    const api = await deletionApi(page, role);
    const manage = page.getByRole("dialog", { name: "삭제 확인 대상", exact: true });
    await manage.getByRole("button", { name: "계정 삭제", exact: true }).click();
    const confirmation = page.getByRole("dialog", { name: "계정을 삭제할까요?" });
    await expect(confirmation).toContainText("target-login");
    await expect(confirmation).toContainText(role === "student" ? "학생 정보와 수강·학습 기록은 남습니다" : "기존 수업 배정과 작성 기록은 남습니다");
    await confirmation.getByRole("button", { name: "취소" }).click();
    expect(api.calls()).toBe(0);
    await expect(manage.getByRole("button", { name: "계정 삭제", exact: true })).toBeFocused();
    await manage.getByRole("button", { name: "계정 삭제", exact: true }).click();
    await confirmation.getByRole("button", { name: "계정 삭제", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "삭제 확인 대상 계정 관리" })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "삭제 확인 대상 계정 관리" })).toHaveCount(0);
    expect(api.calls()).toBe(1);
  });
}

for (const failure of [409, 503]) test(`계정 삭제 ${failure} 오류는 확인 창과 복구 안내를 유지한다`, async ({ page }) => {
  await deletionApi(page, "teacher", failure);
  await page.getByRole("button", { name: "계정 삭제", exact: true }).click();
  const confirmation = page.getByRole("dialog", { name: "계정을 삭제할까요?" });
  await confirmation.getByRole("button", { name: "계정 삭제", exact: true }).click();
  await expect(confirmation.getByRole("alert")).toContainText(failure === 409 ? "최신 목록" : "삭제 결과를 확인하지 못했습니다");
  await expect(confirmation).toBeVisible();
  await expect(page.getByRole("button", { name: "삭제 확인 대상 계정 관리" })).toHaveCount(1);
});

test("본인 관리자 계정에는 삭제 동작을 제공하지 않는다", async ({ page }) => {
  await page.route("**/api/v1/managed-accounts", route => route.fulfill({ json: [{ id: 1, campusId: 1, loginId: "admin", displayName: "캠퍼스 관리자", role: "ADMIN", status: "ACTIVE", capabilities: [], studentId: null, active: true, locked: false, temporaryPassword: false, version: 0 }] }));
  await page.goto("/accounts"); await loginAs(page, "관리자"); await page.goto("/accounts?role=admin");
  await page.getByRole("button", { name: "캠퍼스 관리자 계정 관리" }).click();
  await expect(page.getByRole("dialog")).toContainText("본인 관리자 계정은 삭제할 수 없습니다");
  await expect(page.getByRole("dialog").getByRole("button", { name: "계정 삭제" })).toHaveCount(0);
});

for (const width of [1280, 390]) test(`삭제 확인은 ${width}px에서 대상과 두 작업이 잘리지 않는다`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await deletionApi(page, "student");
  await page.getByRole("button", { name: "계정 삭제", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "계정을 삭제할까요?" });
  await expectDialogFitsViewport(page, dialog);
  await dialog.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
  const cancel = await dialog.getByRole("button", { name: "취소" }).boundingBox();
  const remove = await dialog.getByRole("button", { name: "계정 삭제", exact: true }).boundingBox();
  expect(cancel?.y).toBe(remove?.y); expect(remove!.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press("Tab"); expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath(`account-delete-${width}.png`), fullPage: true });
});

test("학생 상세에서 삭제된 로그인 계정을 새로 발급하고 학생을 중복 등록하지 않는다", async ({ page }) => {
  let created = false; let calls = 0;
  await page.route("**/api/v1/accounts/students/by-student/4", route => {
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({ loginId: "student-4" });
      created = true; calls += 1;
      return route.fulfill({ status: 201, json: { accountId: 902, studentId: 4, loginId: "student-4", temporaryPassword: "NewStudent123", status: "ACTIVE", version: 0 } });
    }
    return created ? route.fulfill({ json: { accountId: 902, studentId: 4, studentName: "샘플학생01", grade: "초5", loginId: "student-4", status: "ACTIVE", version: 0, lastLoginAt: null, instructorName: "Young" } }) : route.fulfill({ status: 404, json: { code: "STUDENT_ACCOUNT_NOT_FOUND" } });
  });
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  const panel = page.getByRole("region", { name: "학생 로그인 계정" });
  await expect(panel).toContainText("연결된 로그인 계정이 없습니다");
  await panel.getByRole("button", { name: "새 계정 발급" }).click();
  const form = page.getByRole("dialog", { name: "학생 계정 만들기" });
  await form.getByLabel("로그인 아이디").fill("Student-4");
  await form.getByRole("button", { name: "학생 계정 만들기" }).click();
  const secret = page.getByRole("dialog", { name: "1개 계정을 발급했습니다" });
  await expect(secret.getByLabel("student-4 임시 비밀번호")).toHaveText("NewStudent123");
  await secret.getByRole("button", { name: "확인 후 닫기" }).click();
  await expect(panel).toContainText("사용 중");
  await expect(panel.getByRole("button", { name: "새 계정 발급" })).toHaveCount(0);
  await page.reload(); await expect(panel).toContainText("사용 중"); expect(calls).toBe(1);
});

test("마지막 페이지의 마지막 학생 계정을 삭제하면 이전 페이지로 돌아온다", async ({ page }) => {
  let deleted = false;
  const targets = Array.from({ length: 21 }, (_, i) => ({ accountId: 900 + i, studentId: 1900 + i, studentName: `계정학생${i}`, grade: "초5", loginId: `login-${i}`, status: "ACTIVE", version: 0, lastLoginAt: null, instructorName: null }));
  await page.route("**/api/v1/accounts/students?*", route => {
    const pageNo = Number(new URL(route.request().url()).searchParams.get("page"));
    const all = deleted ? targets.slice(0, 20) : targets;
    return route.fulfill({ json: { items: all.slice(pageNo * 20, pageNo * 20 + 20), page: pageNo, size: 20, totalElements: all.length, totalPages: Math.ceil(all.length / 20) } });
  });
  await page.route("**/api/v1/accounts/920", route => { deleted = true; return route.fulfill({ status: 204, body: "" }); });
  await page.goto("/accounts"); await loginAs(page, "관리자"); await page.goto("/accounts");
  await page.getByRole("navigation", { name: "학생 계정 목록 페이지" }).getByRole("button", { name: "다음 페이지" }).click();
  await page.getByRole("button", { name: "계정학생20 계정 관리" }).click();
  await page.getByRole("button", { name: "계정 삭제", exact: true }).click();
  await page.getByRole("dialog", { name: "계정을 삭제할까요?" }).getByRole("button", { name: "계정 삭제", exact: true }).click();
  await expect(page.getByRole("button", { name: "계정학생0 계정 관리", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "계정학생20 계정 관리", exact: true })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "학생 계정 목록 페이지" })).toHaveCount(0);
});

test("삭제 변경 이력은 아이디와 처리자를 표시한다", async ({ page }) => {
  await page.route("**/api/v1/managed-accounts/history?*", route => route.fulfill({ json: { items: [{ id: 3001, accountId: 901, changedById: 1, changedByName: "캠퍼스 관리자", action: "DELETED", previousLoginId: null, loginId: "deleted-login", createdAt: "2026-09-19T01:00:00Z" }], page: 0, size: 20, totalElements: 1, totalPages: 1 } }));
  await page.goto("/accounts"); await loginAs(page, "관리자"); await page.goto("/accounts");
  await page.getByRole("button", { name: "변경 이력 보기" }).click();
  const history = page.getByRole("region", { name: "계정 변경 이력" });
  await expect(history).toContainText("계정 삭제"); await expect(history).toContainText("deleted-login"); await expect(history).toContainText("처리자 캠퍼스 관리자");
});
