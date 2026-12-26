import { checkStableSearch } from "./support/stable-search";
import { expect, test, type Page, type Route } from "@playwright/test";

type MockOptions = {
  temporaryLogin?: boolean;
  conflictOnUpdate?: boolean;
  updateValidationOnce?: boolean;
  listFailureStatus?: 401 | 403;
  emptyAccounts?: boolean;
  manyAccounts?: boolean;
  accountRole?: "ADMIN" | "INSTRUCTOR";
  failListAfterIssue?: boolean;
  holdSecretCommand?: boolean;
  expireOnSecretRefresh?: boolean;
  passwordChangeForbiddenOnce?: boolean;
};

async function installAccountApi(page: Page, options: MockOptions = {}) {
  let temporaryLogin = options.temporaryLogin ?? false;
  const accountRole = options.accountRole ?? "ADMIN";
  let updateConflict = options.conflictOnUpdate ?? false;
  let updateValidation = options.updateValidationOnce ?? false;
  let operationalRequests = 0;
  let listRequests = 0;
  let refreshRequests = 0;
  let failNextList = false;
  let expireOnNextList = false;
  let passwordChangeForbidden = options.passwordChangeForbiddenOnce ?? false;
  let releaseSecretCommand = () => undefined;
  const secretCommandGate = new Promise<void>((resolve) => { releaseSecretCommand = resolve; });
  let releaseSecretRefresh = () => undefined;
  const secretRefreshGate = new Promise<void>((resolve) => { releaseSecretRefresh = resolve; });
  const accounts = [
    { accountId: 101, studentId: 201, studentName: "샘플학생01", grade: "초5", loginId: "sample-student", status: "ACTIVE", lastLoginAt: "2026-08-20T01:20:00Z", instructorName: "Young", version: 3 },
    { accountId: 102, studentId: 202, studentName: "학년 없는 학생", grade: null, loginId: "student102", status: "ISSUANCE_PENDING", lastLoginAt: null, instructorName: null, version: 0 },
    ...Array.from({ length: options.manyAccounts ? 20 : 0 }, (_, index) => ({
      accountId: 1_001 + index,
      studentId: 2_001 + index,
      studentName: `추가 학생 ${index + 1}`,
      grade: "중1",
      loginId: `student${1_001 + index}`,
      status: "ACTIVE",
      lastLoginAt: null,
      instructorName: "Young",
      version: 0,
    })),
  ];

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path.endsWith("/auth/login")) {
      return route.fulfill({ json: { accessToken: "access", refreshToken: "refresh", tokenType: "Bearer", expiresIn: 3600, passwordChangeRequired: temporaryLogin } });
    }
    if (path.endsWith("/auth/refresh")) {
      refreshRequests += 1;
      if (expireOnNextList) return route.fulfill({ status: 403, json: {} });
      if (temporaryLogin) return route.fulfill({ status: 403, json: {} });
      return route.fulfill({ json: { accessToken: "access-restored", refreshToken: "refresh-restored", tokenType: "Bearer", expiresIn: 3600, passwordChangeRequired: false } });
    }
    if (path.endsWith("/auth/logout")) return route.fulfill({ status: 204, body: "" });
    if (path.endsWith("/accounts/me/password") && request.method() === "PUT") {
      expect(request.postDataJSON()).toEqual({ newPassword: "12345" });
      if (passwordChangeForbidden) {
        passwordChangeForbidden = false;
        return route.fulfill({ status: 403, json: { code: "PASSWORD_CHANGE_REQUIRED" } });
      }
      temporaryLogin = false;
      return route.fulfill({ status: 204, body: "" });
    }
    if (path.endsWith("/accounts/me")) {
      return route.fulfill({ json: { id: 1, campusId: 1, loginId: "admin", displayName: accountRole === "ADMIN" ? "캠퍼스 관리자" : "Young", role: accountRole, status: "ACTIVE", capabilities: [], studentId: null, active: true, locked: false, temporaryPassword: temporaryLogin } });
    }
    if (path.endsWith("/accounts/students/issue-pending") && request.method() === "POST") {
      if (options.holdSecretCommand) await secretCommandGate;
      const target = accounts.find((account) => account.status === "ISSUANCE_PENDING");
      if (!target) return route.fulfill({ json: { issuedCount: 0, items: [] } });
      target.status = "ACTIVE";
      target.version += 1;
      failNextList = options.failListAfterIssue ?? false;
      expireOnNextList = options.expireOnSecretRefresh ?? false;
      return route.fulfill({ headers: { "cache-control": "no-store", pragma: "no-cache" }, json: { issuedCount: 1, items: [{ accountId: target.accountId, studentId: target.studentId, loginId: target.loginId, temporaryPassword: "Issued12345", status: "ACTIVE", version: target.version }] } });
    }
    const temporaryPasswordMatch = path.match(/\/accounts\/students\/(\d+)\/temporary-password$/);
    if (temporaryPasswordMatch && request.method() === "POST") {
      if (options.holdSecretCommand) await secretCommandGate;
      const target = accounts.find((account) => account.accountId === Number(temporaryPasswordMatch[1]))!;
      target.status = "ACTIVE";
      target.version += 1;
      expireOnNextList = options.expireOnSecretRefresh ?? false;
      return route.fulfill({ headers: { "cache-control": "no-store", pragma: "no-cache" }, json: { accountId: target.accountId, temporaryPassword: "Reset12345", status: "ACTIVE", version: target.version } });
    }
    const accountMatch = path.match(/\/accounts\/students\/(\d+)$/);
    if (accountMatch && request.method() === "PUT") {
      if (updateValidation) {
        updateValidation = false;
        return route.fulfill({ status: 400, json: { code: "INVALID_LOGIN_ID" } });
      }
      if (updateConflict) {
        updateConflict = false;
        return route.fulfill({ status: 409, json: {} });
      }
      const target = accounts.find((account) => account.accountId === Number(accountMatch[1]))!;
      const body = request.postDataJSON() as { loginId: string; status: "ACTIVE" | "ISSUANCE_PENDING" | "LOCKED"; version: number };
      expect(body.version).toBe(target.version);
      Object.assign(target, { loginId: body.loginId.toLowerCase(), status: body.status, version: target.version + 1 });
      return route.fulfill({ json: target });
    }
    if (path.endsWith("/accounts/students") && request.method() === "GET") {
      listRequests += 1;
      if (expireOnNextList) {
        if (options.expireOnSecretRefresh) await secretRefreshGate;
        return route.fulfill({ status: 401, json: {} });
      }
      if (options.listFailureStatus) return route.fulfill({ status: options.listFailureStatus, json: {} });
      if (failNextList) {
        failNextList = false;
        return route.fulfill({ status: 500, json: {} });
      }
      const keyword = (url.searchParams.get("keyword") ?? "").toLowerCase();
      const status = url.searchParams.get("status");
      const filtered = options.emptyAccounts
        ? []
        : accounts.filter((account) => (!keyword || `${account.studentName} ${account.grade ?? ""} ${account.loginId} ${account.instructorName ?? ""}`.toLowerCase().includes(keyword)) && (!status || account.status === status));
      const pageNumber = Number(url.searchParams.get("page") ?? 0);
      const pageSize = Number(url.searchParams.get("size") ?? 20);
      const items = filtered.slice(pageNumber * pageSize, (pageNumber + 1) * pageSize);
      const totalPages = filtered.length === 0 ? 0 : Math.ceil(filtered.length / pageSize);
      return route.fulfill({ json: { items, page: pageNumber, size: pageSize, totalElements: filtered.length, totalPages } });
    }
    if (path.endsWith("/academic/schedule")) {
      operationalRequests += 1;
      return route.fulfill({ json: { items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 } });
    }
    if (path.endsWith("/attendance/today")) {
      operationalRequests += 1;
      return route.fulfill({ json: { date: "2026-08-21", items: [], summary: { totalCount: 0, checkedCount: 0, lateCount: 0, notArrivedCount: 0, absentCount: 0, smsAttentionCount: 0 }, page: 0, size: 100, totalElements: 0, totalPages: 0 } });
    }
    if (path.endsWith("/attendance/makeups")) {
      operationalRequests += 1;
      return route.fulfill({ json: { items: [], summary: { requestedCount: 0, scheduledCount: 0, completedCount: 0 }, page: 0, size: 100, totalElements: 0, totalPages: 0 } });
    }
    if (path.endsWith("/students")) {
      operationalRequests += 1;
      return route.fulfill({ json: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } });
    }
    if (path.endsWith("/accounts/instructors")) {
      operationalRequests += 1;
      return route.fulfill({ json: [] });
    }
    return route.fulfill({ status: 404, json: {} });
  });

  return {
    useRegularLogin: () => { temporaryLogin = false; },
    getListRequests: () => listRequests,
    getOperationalRequests: () => operationalRequests,
    getRefreshRequests: () => refreshRequests,
    releaseSecretCommand,
    releaseSecretRefresh,
  };
}

async function login(page: Page, password = "demo") {
  await page.getByLabel("아이디", { exact: true }).fill("admin");
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
}

const hasValidFocusOutsideDialog = (page: Page) => page.evaluate(() => {
  const active = document.activeElement;
  return active instanceof HTMLElement
    && active.isConnected
    && active.matches("a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])")
    && !active.closest("[role='dialog']");
});

for (const size of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1280, height: 720 }]) {
  test(`학생 아이디 편집 중 재발급을 막고 저장 후 새 아이디를 확인한다 (${size.width}px)`, async ({ page }, info) => {
    await page.setViewportSize(size);
    await installAccountApi(page);
    await page.goto("/accounts");
    await login(page);
    const manage = page.getByRole("button", { name: "샘플학생01 계정 관리" });
    await manage.click();
    const dialog = page.getByRole("dialog", { name: "샘플학생01" });
    const input = dialog.getByLabel("로그인 아이디");
    const reset = dialog.getByRole("button", { name: "임시 비밀번호 재발급" });
    const message = "아이디 변경을 저장한 뒤 재발급할 수 있어요.";
    const hint = dialog.getByText(message);
    await input.fill("student-new");
    await expect(reset).toBeDisabled();
    await expect(reset).toHaveAccessibleDescription(message);
    await expect(hint).toBeVisible();
    const buttonBox = (await reset.boundingBox())!;
    const hintBox = (await hint.boundingBox())!;
    expect(buttonBox.height).toBeGreaterThanOrEqual(44);
    expect(hintBox.y).toBeGreaterThanOrEqual(buttonBox.y + buttonBox.height);
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`student-edit-${size.width}.png`), animations: "disabled" });

    await input.clear();
    await expect(reset).toBeDisabled();
    await expect(reset).toHaveAccessibleDescription("아이디를 입력하고 저장한 뒤 재발급할 수 있어요.");
    await input.fill(" sample-student ");
    await expect(reset).toBeEnabled();
    const status = dialog.getByLabel("계정 상태");
    await input.press("Tab");
    await expect(status).toBeFocused();
    await status.selectOption("locked");
    await expect(reset).toBeDisabled();
    await expect(reset).toHaveAccessibleDescription("계정 상태 변경을 저장한 뒤 재발급할 수 있어요.");
    await page.screenshot({ path: info.outputPath(`student-status-${size.width}.png`), animations: "disabled" });
    await page.keyboard.press("Escape");
    const discard = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
    await discard.getByRole("button", { name: "계속 작성" }).click();
    await expect(status).toBeFocused();
    await expect(status).toHaveValue("locked");
    await input.fill("student-new");
    await expect(reset).toHaveAccessibleDescription("아이디와 계정 상태 변경을 저장한 뒤 재발급할 수 있어요.");
    await status.selectOption("active");
    await dialog.getByRole("button", { name: "닫기", exact: true }).click();
    await discard.getByRole("button", { name: "닫기" }).click();
    await expect(dialog).toBeHidden();
    await manage.click();
    await expect(input).toHaveValue("sample-student");
    await expect(reset).toBeEnabled();
    await expect(hint).toBeHidden();
    await input.fill("student-new");
    await dialog.getByRole("button", { name: "저장", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("row", { name: /샘플학생01/ })).toContainText("student-new");
    await manage.click();
    await reset.click();
    const confirmation = page.getByRole("dialog", { name: "임시 비밀번호를 재발급할까요?" });
    await expect(confirmation).toContainText("샘플학생01 학생 (아이디 student-new)");
    await expect(confirmation).toContainText("모든 기기에서 로그아웃");
    await expect(confirmation.getByRole("button", { name: "취소" })).toBeFocused();
    await confirmation.getByRole("button", { name: "취소" }).click();
    await expect(reset).toBeFocused();
    await reset.click();
    await page.screenshot({ path: info.outputPath(`student-confirm-${size.width}.png`), animations: "disabled" });
    await confirmation.getByRole("button", { name: "재발급" }).click();
    await expect(page.getByLabel("student-new 임시 비밀번호")).toHaveText("Reset12345");
  });
}

test("관리자는 학생 계정 lifecycle을 서버 응답과 재조회로 관리한다", async ({ page }) => {
  const mock = await installAccountApi(page);
  await page.goto("/accounts");
  await login(page);

  await expect(page.getByText("학년 미등록")).toBeVisible();
  await expect(page.getByText("담당 강사 미배정")).toBeVisible();
  await expect(page.getByText("로그인 기록 없음")).toBeVisible();

  await page.getByLabel("학생 계정 검색").fill("학년 없는");
  await expect(page.getByRole("row", { name: /샘플학생01/ })).toHaveCount(0);
  await page.getByLabel("학생 계정 검색").fill("");
  await page.getByLabel("계정 상태").selectOption("issuance-pending");
  await expect(page.getByRole("row", { name: /학년 없는 학생/ })).toBeVisible();
  await page.getByLabel("계정 상태").selectOption("");

  await page.getByRole("button", { name: "미발급 일괄 발급" }).click();
  await page.getByRole("button", { name: "전체 발급", exact: true }).click();
  await expect(page.getByLabel("student102 임시 비밀번호")).toHaveText("Issued12345");
  await page.getByRole("button", { name: "확인 후 닫기" }).click();
  await expect(page.getByText("Issued12345")).toHaveCount(0);
  await expect(page.getByRole("row", { name: /학년 없는 학생/ })).toContainText("사용 중");

  await page.getByRole("button", { name: "샘플학생01 계정 관리" }).click();
  await page.getByLabel("계정 상태").last().selectOption("locked");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("row", { name: /샘플학생01/ })).toContainText("잠김");

  await page.getByRole("button", { name: "샘플학생01 계정 관리" }).click();
  await page.getByRole("button", { name: "임시 비밀번호 재발급" }).click();
  await page.getByRole("button", { name: "재발급", exact: true }).click();
  await expect(page.getByLabel("sample-student 임시 비밀번호")).toHaveText("Reset12345");
  await page.getByRole("button", { name: "확인 후 닫기" }).click();
  await expect(page.getByText("Reset12345")).toHaveCount(0);
  expect(mock.getListRequests()).toBeGreaterThanOrEqual(4);
});

test("계정 version 충돌은 저장 성공으로 보이지 않고 다시 확인하도록 안내한다", async ({ page }) => {
  await installAccountApi(page, { conflictOnUpdate: true });
  await page.goto("/accounts");
  await login(page);
  await page.getByRole("button", { name: "샘플학생01 계정 관리" }).click();
  await page.getByRole("textbox", { name: "로그인 아이디", exact: true }).fill("changed-id");
  await page.getByRole("button", { name: "저장", exact: true }).click();

  await expect(page.getByText("다른 변경과 충돌했습니다. 목록을 다시 확인한 뒤 시도해 주세요.")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("발급 대기 계정은 상태를 유지하면서 로그인 아이디를 변경한다", async ({ page }) => {
  await installAccountApi(page);
  await page.goto("/accounts");
  await login(page);
  await page.getByRole("button", { name: "학년 없는 학생 계정 관리" }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("계정 상태")).toBeDisabled();
  await expect(dialog.getByLabel("계정 상태")).toHaveValue("issuance-pending");
  await dialog.getByLabel("로그인 아이디").fill("student-renamed");
  await dialog.getByRole("button", { name: "저장", exact: true }).click();

  await expect(page.getByRole("row", { name: /학년 없는 학생/ })).toContainText("student-renamed");
  await expect(page.getByRole("row", { name: /학년 없는 학생/ })).toContainText("발급 전");
});

test("마지막 페이지 항목이 필터에서 빠지면 이전 유효 페이지를 다시 조회한다", async ({ page }) => {
  await installAccountApi(page, { manyAccounts: true });
  await page.goto("/accounts");
  await login(page);
  await page.getByLabel("계정 상태").selectOption("active");
  await page.getByRole("button", { name: "다음" }).click();

  await expect(page.getByText("2 / 2")).toBeVisible();
  await page.getByRole("button", { name: "추가 학생 20 계정 관리" }).click();
  await page.getByRole("dialog").getByLabel("계정 상태").selectOption("locked");
  await page.getByRole("dialog").getByRole("button", { name: "저장", exact: true }).click();

  await expect(page.getByRole("row", { name: /샘플학생01/ })).toBeVisible();
  await expect(page.getByText("조건에 맞는 학생 계정이 없습니다.")).toHaveCount(0);
  await expect(page.getByText("2 / 2")).toHaveCount(0);
});

test("학생 계정 validation 오류는 입력 modal을 유지하고 성공으로 표시하지 않는다", async ({ page }) => {
  await installAccountApi(page, { updateValidationOnce: true });
  await page.goto("/accounts");
  await login(page);
  await page.getByRole("button", { name: "샘플학생01 계정 관리" }).click();
  await page.getByRole("textbox", { name: "로그인 아이디", exact: true }).fill("invalid login id");
  await page.getByRole("button", { name: "저장", exact: true }).click();

  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("로그인 아이디와 계정 상태를 확인해 주세요.")).toBeVisible();
  await expect(page.getByText("샘플학생01 학생 계정을 저장했습니다.")).toHaveCount(0);
});

test("빈 서버 목록은 fixture 계정 없이 빈 상태를 표시한다", async ({ page }) => {
  await installAccountApi(page, { emptyAccounts: true });
  await page.goto("/accounts");
  await login(page);

  await expect(page.getByText("조건에 맞는 학생 계정이 없습니다.")).toBeVisible();
  await expect(page.getByText("샘플학생01")).toHaveCount(0);
});

test("학생 계정 목록 403은 refresh하지 않고 권한 오류로 남긴다", async ({ page }) => {
  const mock = await installAccountApi(page, { listFailureStatus: 403 });
  await page.goto("/accounts");
  await login(page);

  await expect(page.getByRole("alert").filter({ hasText: "이 작업을 할 수 있는 권한이 없어요." })).toBeVisible();
  expect(mock.getRefreshRequests()).toBe(0);
});

test("학생 계정 목록 401은 한 번 갱신 후에도 거부되면 로그인으로 돌아간다", async ({ page }) => {
  const mock = await installAccountApi(page, { listFailureStatus: 401 });
  await page.goto("/accounts");
  await login(page);

  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("로그인 시간이 만료되었습니다.");
  expect(mock.getRefreshRequests()).toBe(1);
});

test("태블릿 계정 목록은 보조 열을 줄여 화면 밖으로 잘리지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await installAccountApi(page);
  await page.goto("/accounts");
  await login(page);

  const table = page.getByRole("table", { name: "학생 계정 목록" });
  await expect(table).toBeVisible();
  const box = await table.boundingBox();
  expect(box).not.toBeNull();
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(768);
});

test("발급 성공 뒤 목록 재조회가 실패해도 1회 임시 비밀번호를 잃지 않는다", async ({ page }) => {
  await installAccountApi(page, { failListAfterIssue: true });
  await page.goto("/accounts");
  await login(page);
  await page.getByRole("button", { name: "미발급 일괄 발급" }).click();
  await page.getByRole("button", { name: "전체 발급", exact: true }).click();

  await expect(page.getByLabel("student102 임시 비밀번호")).toHaveText("Issued12345");
  await expect(page.getByText("계정은 발급했습니다. 임시 비밀번호를 먼저 전달하고 목록은 나중에 다시 확인해 주세요.")).toBeVisible();
});

test("1회 임시 비밀번호는 명시적으로 확인하기 전 닫히지 않고 modal 안에 focus를 유지한다", async ({ page }) => {
  await installAccountApi(page);
  await page.goto("/accounts");
  await login(page);
  const issueButton = page.getByRole("button", { name: "미발급 일괄 발급" });
  await issueButton.click();
  await page.getByRole("button", { name: "전체 발급", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: /계정을 발급했습니다/ });
  const confirm = dialog.getByRole("button", { name: "확인 후 닫기" });
  await expect(dialog).toBeFocused();
  await expect(dialog.getByRole("button", { exact: true, name: "닫기" })).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await page.locator(".schedule-modal-backdrop").last().click({ position: { x: 2, y: 2 } });
  await expect(dialog).toBeVisible();

  await page.keyboard.press("Shift+Tab");
  await expect(confirm).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("link")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: /로그인 안내 복사/ })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(confirm).toBeFocused();
  await confirm.click();
  await expect(page.getByText("Issued12345")).toHaveCount(0);
  expect(await hasValidFocusOutsideDialog(page)).toBe(true);
});

test("재발급 요청 중 계정 화면을 벗어나도 전역 modal이 1회 비밀번호를 보존한다", async ({ page }) => {
  const mock = await installAccountApi(page, { holdSecretCommand: true });
  await page.goto("/accounts");
  await login(page);
  await page.getByRole("button", { name: "샘플학생01 계정 관리" }).click();
  const resetRequest = page.waitForRequest((request) => request.url().endsWith("/accounts/students/101/temporary-password"));
  await page.getByRole("button", { name: "임시 비밀번호 재발급" }).click();
  await page.getByRole("button", { name: "재발급", exact: true }).click();
  await resetRequest;

  await page.evaluate(() => {
    history.pushState({}, "", "/dashboard");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page).toHaveURL(/\/dashboard$/);

  mock.releaseSecretCommand();
  await expect(page.getByLabel("sample-student 임시 비밀번호")).toHaveText("Reset12345");
  await page.getByRole("button", { name: /캠퍼스 관리자/ }).last().evaluate((button: HTMLButtonElement) => button.click());
  await page.getByRole("button", { name: "로그아웃" }).evaluate((button: HTMLButtonElement) => button.click());
  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
  await expect(page.getByLabel("sample-student 임시 비밀번호")).toHaveText("Reset12345");
  await page.getByRole("button", { name: "확인 후 닫기" }).click();
  await expect(page.getByText("Reset12345")).toHaveCount(0);
});

test("좁은 화면에서도 긴 학생 아이디가 재발급 확인 창과 결과 창 안에 보인다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installAccountApi(page);
  await page.goto("/accounts");
  await login(page);
  const manage = page.getByRole("button", { name: "샘플학생01 계정 관리" });
  await manage.click();
  const id = "a".repeat(100);
  const dialog = page.getByRole("dialog", { name: "샘플학생01" });
  await dialog.getByLabel("로그인 아이디").fill(id);
  await dialog.getByRole("button", { name: "저장", exact: true }).click();
  await expect(dialog).toBeHidden();
  await manage.click();
  await dialog.getByRole("button", { name: "임시 비밀번호 재발급" }).click();
  const confirmation = page.getByRole("dialog", { name: "임시 비밀번호를 재발급할까요?" });
  await expect(confirmation).toContainText(id);
  expect(await confirmation.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await confirmation.getByRole("button", { name: "재발급" }).click();
  const result = page.getByRole("dialog", { name: "임시 비밀번호를 재발급했습니다" });
  await expect(result).toContainText(id);
  expect(await result.getByText(id, { exact: true }).evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await result.getByRole("button", { name: "확인 후 닫기" }).click();
  await expect(result).toBeHidden();
});

test("잠긴 계정 재발급으로 필터 목록에서 제거돼도 전역 modal은 비밀번호를 유지한다", async ({ page }) => {
  await installAccountApi(page);
  await page.goto("/accounts");
  await login(page);
  await page.getByRole("button", { name: "샘플학생01 계정 관리" }).click();
  await page.getByRole("dialog").getByLabel("계정 상태").selectOption("locked");
  await page.getByRole("dialog").getByRole("button", { name: "저장", exact: true }).click();
  await page.getByLabel("계정 상태", { exact: true }).selectOption("locked");
  await page.getByRole("button", { name: "샘플학생01 계정 관리" }).click();
  await page.getByRole("button", { name: "임시 비밀번호 재발급" }).click();
  await expect(page.getByRole("dialog", { name: "임시 비밀번호를 재발급할까요?" })).toContainText("계정 잠금이 해제됩니다.");
  await page.getByRole("button", { name: "재발급", exact: true }).click();

  await expect(page.getByLabel("sample-student 임시 비밀번호")).toHaveText("Reset12345");
  await expect(page.getByRole("row", { name: /샘플학생01/ })).toHaveCount(0);
  await expect(page.getByLabel("sample-student 임시 비밀번호")).toHaveText("Reset12345");
  await page.getByRole("button", { name: "확인 후 닫기" }).click();
  await expect(page.getByText("Reset12345")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("");
  expect(await hasValidFocusOutsideDialog(page)).toBe(true);
});

test("발급 후 목록 갱신의 401 처리 전에 1회 비밀번호를 먼저 표시한다", async ({ page }) => {
  const mock = await installAccountApi(page, { expireOnSecretRefresh: true });
  await page.goto("/accounts");
  await login(page);
  await page.getByRole("button", { name: "미발급 일괄 발급" }).click();
  await page.getByRole("button", { name: "전체 발급", exact: true }).click();

  await expect(page.getByLabel("student102 임시 비밀번호")).toHaveText("Issued12345");
  mock.releaseSecretRefresh();
  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
  await expect(page.getByLabel("student102 임시 비밀번호")).toHaveText("Issued12345");
  expect(mock.getRefreshRequests()).toBe(1);
});

test("재발급 후 목록 갱신의 401 처리 전에 새 비밀번호를 먼저 표시한다", async ({ page }) => {
  const mock = await installAccountApi(page, { expireOnSecretRefresh: true });
  await page.goto("/accounts");
  await login(page);
  await page.getByRole("button", { name: "샘플학생01 계정 관리" }).click();
  await page.getByRole("button", { name: "임시 비밀번호 재발급" }).click();
  await page.getByRole("button", { name: "재발급", exact: true }).click();

  await expect(page.getByLabel("sample-student 임시 비밀번호")).toHaveText("Reset12345");
  mock.releaseSecretRefresh();
  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
  await expect(page.getByLabel("sample-student 임시 비밀번호")).toHaveText("Reset12345");
  expect(mock.getRefreshRequests()).toBe(1);
});

test("관리자가 아닌 계정은 계정 관리 URL과 목록 API에 접근하지 않는다", async ({ page }) => {
  const mock = await installAccountApi(page, { accountRole: "INSTRUCTOR" });
  await page.goto("/accounts");
  await login(page);

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "강사 홈" })).toBeVisible();
  expect(mock.getListRequests()).toBe(0);
});

test("임시 비밀번호 사용자는 직접 URL을 우회하지 못하고 변경 후 재로그인한다", async ({ page }) => {
  const mock = await installAccountApi(page, { temporaryLogin: true });
  await page.goto("/dashboard");
  await login(page, "Temporary123");

  await expect(page).toHaveURL(/\/change-password$/);
  await expect(page.getByRole("heading", { name: "새 비밀번호 설정" })).toBeVisible();
  expect(mock.getOperationalRequests()).toBe(0);

  await page.evaluate(() => {
    history.pushState({}, "", "/accounts");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page).toHaveURL(/\/change-password$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
  expect(mock.getRefreshRequests()).toBe(1);
  await login(page, "Temporary123");
  await expect(page).toHaveURL(/\/change-password$/);
  await expect(page.getByLabel("현재 임시 비밀번호")).toHaveCount(0);
  await page.getByLabel("새 비밀번호", { exact: true }).fill("12345");
  await page.getByLabel("새 비밀번호 확인").fill("12345");
  await page.getByRole("button", { name: "비밀번호 변경", exact: true }).click();

  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("새 비밀번호로 다시 로그인");
  expect(await page.evaluate(() => sessionStorage.getItem("campus-os.session.refresh-token"))).toBeNull();
});

for (const exit of ["cancel", "expired", "changed"] as const) {
  test(`임시 비밀번호 화면 종료(${exit}) 뒤 다른 계정은 변경 화면으로 돌아가지 않는다`, async ({ page }) => {
    const mock = await installAccountApi(page, { temporaryLogin: true });
    await page.goto("/accounts");
    await login(page, "Temporary123");
    await expect(page).toHaveURL(/\/change-password$/);
    let pendingLogout: Route | undefined;
    if (exit === "cancel") {
      // Server revocation must not keep the old route alive for the next login.
      await page.route("**/api/v1/auth/logout", (route) => { pendingLogout = route; });
      await page.getByRole("button", { name: "다른 계정으로 로그인" }).click();
    } else if (exit === "expired") {
      await page.reload();
    } else {
      await expect(page.getByLabel("현재 임시 비밀번호")).toHaveCount(0);
      await page.getByLabel("새 비밀번호", { exact: true }).fill("12345");
      await page.getByLabel("새 비밀번호 확인").fill("12345");
      await page.getByRole("button", { name: "비밀번호 변경", exact: true }).click();
    }
    await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => sessionStorage.getItem("campus-os.session.refresh-token"))).toBeNull();
    mock.useRegularLogin();
    await page.getByLabel("아이디", { exact: true }).fill("other-admin");
    await page.getByLabel("비밀번호", { exact: true }).fill("Regular123");
    await page.getByRole("button", { name: "로그인", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    if (pendingLogout) {
      await pendingLogout.fulfill({ status: 204, body: "" });
      await expect(page.getByRole("heading", { name: "대시보드", level: 1, exact: true })).toBeVisible();
    }
    await expect(page.getByRole("heading", { name: /새 비밀번호 설정|비밀번호 변경/ })).toHaveCount(0);
  });
}

test("비밀번호 변경 403 뒤 계정 재검증도 최초 로그인 hard gate를 해제하지 않는다", async ({ page }) => {
  const mock = await installAccountApi(page, { temporaryLogin: true, passwordChangeForbiddenOnce: true });
  await page.goto("/accounts");
  await login(page, "Temporary123");
  await expect(page.getByLabel("현재 임시 비밀번호")).toHaveCount(0);
  await page.getByLabel("새 비밀번호", { exact: true }).fill("12345");
  await page.getByLabel("새 비밀번호 확인").fill("12345");
  await page.getByRole("button", { name: "비밀번호 변경", exact: true }).click();

  await expect(page.getByRole("heading", { name: "새 비밀번호 설정" })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("비밀번호 변경이 필요한 계정인지 다시 확인");
  await page.evaluate(() => {
    history.pushState({}, "", "/dashboard");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page).toHaveURL(/\/change-password$/);
  expect(mock.getOperationalRequests()).toBe(0);
});

for (const width of [1280, 768, 390]) {
  test(`강제 비밀번호 변경은 ${width}px에서 새 비밀번호만 요청하고 조건을 검증한다`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await installAccountApi(page, { temporaryLogin: true });
    await page.goto("/accounts");
    await login(page, "Temporary123");
    await expect(page).toHaveURL(/\/change-password$/);
    const password = page.getByLabel("새 비밀번호", { exact: true });
    const confirmation = page.getByLabel("새 비밀번호 확인");
    await expect(page.getByLabel("현재 임시 비밀번호")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`password-change-${width}.png`), fullPage: true });
    for (const invalid of ["1234", "12 45"]) {
      await password.fill(invalid);
      await confirmation.fill(invalid);
      await page.getByRole("button", { name: "비밀번호 변경", exact: true }).click();
      await expect(page.getByRole("alert")).toContainText("5~72자");
    }
    const a = await password.boundingBox();
    const b = await confirmation.boundingBox();
    expect(a!.height).toBe(b!.height);
    expect(a!.height).toBeGreaterThanOrEqual(40);
    expect(a!.y + a!.height).toBeLessThanOrEqual(b!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await password.fill("");
    await confirmation.fill("");

  });
}

for (const width of [1280, 768, 390]) {
  test(`검색 중 입력창과 필터 위치 유지 · ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : 844 });
    await installAccountApi(page); await page.goto("/accounts"); await login(page);
    await expect(page.getByRole("row", { name: /샘플학생01/ }).first()).toBeVisible();
    await checkStableSearch(page, "학생 계정 검색", "계정 상태", "/accounts/students");
  });
}

test("다른 메뉴에서 계정 관리로 돌아오면 학생 계정 검색을 비운다", async ({ page }) => {
  await installAccountApi(page);
  await page.goto("/accounts");
  await login(page);
  const search = page.getByLabel("학생 계정 검색");
  await search.fill("샘플");
  const roles = page.getByRole("navigation", { name: "계정 역할 필터" });
  await roles.getByRole("button", { name: "강사" }).click();
  await roles.getByRole("button", { name: "학생" }).click();
  await expect(search).toHaveValue("");
  await search.fill("샘플");
  await page.getByRole("link", { name: "대시보드", exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
  await expect(search).toBeHidden();
  await page.goBack();
  await expect(search).toHaveValue("");
});
