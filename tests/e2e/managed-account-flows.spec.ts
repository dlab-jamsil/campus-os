import type { Page } from "@playwright/test";
import { test, expect, loginWithCredentials, expectDialogFitsViewport } from "./support/core-flow-fixture";

async function managedApi(page: Page, conflict = false, role = "INSTRUCTOR") {
  const common = { campusId: 1, status: "ACTIVE", capabilities: [], studentId: null, active: true, locked: false, temporaryPassword: false, version: 0 };
  const accounts = [{ ...common, id: 901, loginId: "teacher-old", displayName: role === "ADMIN" ? "추가 관리자" : "추가 강사", role }];
  let rejectOnce = conflict;
  let writes = 0;
  await page.route("**/api/v1/accounts/students?*", (route) => route.fulfill({ json: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } }));
  await page.route("**/api/v1/managed-accounts**", async (route) => {
    const req = route.request();
    if (req.method() === "GET") return route.fulfill({ json: accounts });
    const body = req.postDataJSON();
    writes += 1;
    if (rejectOnce) { rejectOnce = false; return route.fulfill({ status: 409, json: { code: "LOGIN_ID_CONFLICT" } }); }
    if (req.method() === "PUT") {
      expect(body.version).toBe(0);
      accounts[0] = { ...accounts[0], loginId: body.loginId, version: 1 };
      return route.fulfill({ json: accounts[0] });
    }
    if (new URL(req.url()).pathname.endsWith("/temporary-password")) {
      expect(body.version).toBe(accounts[0].version);
      accounts[0] = { ...accounts[0], temporaryPassword: true, version: body.version + 1 };
      return route.fulfill({ json: { account: accounts[0], temporaryPassword: "Generated123" } });
    }
    const account = { ...common, ...body, id: 902, temporaryPassword: true };
    accounts.push(account);
    return route.fulfill({ status: 201, json: { account, temporaryPassword: "Generated123" } });
  });
  return { writes: () => writes };
}
async function openAccounts(page: Page) {
  await page.goto("/accounts");
  await loginWithCredentials(page, "admin");
  await page.goto("/accounts");
  await expect(page.getByRole("heading", { name: "계정 관리" })).toBeVisible();
}

test("학생 계정 추가는 학생 선택과 아이디 입력 후 계정을 만들고 비밀번호를 한 번 표시한다", async ({ page }) => {
  const api = await managedApi(page);
  let attempts = 0;
  await page.route("**/api/v1/accounts/students/by-student/*", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    attempts += 1;
    if (attempts === 1) return route.fulfill({ status: 409, json: { code: "LOGIN_ID_CONFLICT" } });
    expect(route.request().postDataJSON()).toEqual({ loginId: "student-new" });
    return route.fulfill({ status: 201, json: { accountId: 999, studentId: Number(new URL(route.request().url()).pathname.split("/").at(-1)), loginId: "student-new", temporaryPassword: "012345", status: "ACTIVE", version: 0 } });
  });
  await openAccounts(page);
  await page.getByRole("button", { name: "계정 추가", exact: true }).click();
  const form = page.getByRole("dialog", { name: "계정 추가", exact: true });
  const search = form.getByRole("combobox", { name: "학생 검색" });
  await search.click();
  const firstOption = form.getByRole("listbox", { name: "학생 검색" }).getByRole("option").first();
  const selectedName = (await firstOption.locator("strong").textContent())!;
  await firstOption.click();
  const change = form.getByRole("button", { name: `선택한 학생 ${selectedName} 변경` });
  await expect(change).toBeVisible();
  await form.getByLabel("로그인 아이디").fill("student-taken");
  await form.getByRole("button", { name: "학생 계정 만들기" }).click();
  await expect(form.getByRole("alert")).toContainText("이미 사용 중인 아이디");
  await expect(change).toBeVisible();
  await form.getByLabel("로그인 아이디").fill("Student-New");
  await form.getByRole("button", { name: "학생 계정 만들기" }).click();
  const secret = page.getByRole("dialog", { name: "1개 계정을 발급했습니다" });
  await expect(secret.getByLabel("student-new 임시 비밀번호")).toHaveText("012345");
  await secret.getByRole("button", { name: "확인 후 닫기" }).click();
  await expect(page).toHaveURL(/\/accounts/);
  await expect(page.getByText("012345", { exact: true })).toHaveCount(0);
  expect(api.writes()).toBe(0);
});

for (const role of ["teacher", "admin"] as const) {
  test(`${role} 계정 추가는 중복 아이디를 보존하고 발급 비밀번호를 한 번 표시한다`, async ({ page }) => {
    await managedApi(page, true);
    await openAccounts(page);
    await page.getByRole("button", { name: "계정 추가", exact: true }).click();
    let dialog = page.getByRole("dialog", { name: "계정 추가", exact: true });
    await dialog.getByLabel("계정 역할").selectOption(role);
    await dialog.getByLabel("이름", { exact: true }).fill("새 계정 사용자");
    await dialog.getByLabel("로그인 아이디", { exact: true }).fill("new-account");
    await dialog.getByRole("button", { name: "계정 추가", exact: true }).click();
    await expect(dialog.getByRole("alert")).toContainText("이미 사용 중인 아이디");
    await expect(dialog.getByLabel("이름", { exact: true })).toHaveValue("새 계정 사용자");
    await dialog.getByLabel("로그인 아이디", { exact: true }).fill("new-account2");
    await dialog.getByRole("button", { name: "계정 추가", exact: true }).click();
    dialog = page.getByRole("dialog", { name: "임시 비밀번호를 발급했습니다" });
    await expect(dialog.getByLabel("임시 비밀번호", { exact: true })).toHaveText("Generated123");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "확인 후 닫기" }).click();
    await expect(page.getByText("Generated123")).toHaveCount(0);
    await expect(page.getByRole("table")).toContainText("new-account2");
    const storage = await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }));
    expect(storage).not.toContain("Generated123");
  });
}

test("관리자 아이디 변경을 취소하거나 계속 작성하고 저장된 아이디로 재발급을 확인한다", async ({ page }) => {
  const api = await managedApi(page, false, "ADMIN");
  await openAccounts(page);
  await page.getByRole("navigation", { name: "계정 역할 필터" }).getByRole("button", { name: "관리자", exact: true }).click();
  await page.getByRole("button", { name: "추가 관리자 계정 관리" }).click();
  const dialog = page.getByRole("dialog", { name: "추가 관리자" });
  const input = dialog.getByLabel("로그인 아이디");
  const reset = dialog.getByRole("button", { name: "임시 비밀번호 재발급" });
  await input.fill(" TEACHER-OLD ");
  await reset.click();
  const confirmation = page.getByRole("dialog", { name: "teacher-old 계정의 임시 비밀번호를 다시 발급할까요?" });
  await confirmation.getByRole("button", { name: "취소" }).click();
  await input.clear();
  await expect(reset).toBeDisabled();
  await expect(reset).toHaveAccessibleDescription("아이디를 입력하고 저장한 뒤 재발급할 수 있어요.");
  await input.fill("admin-new");
  await expect(reset).toBeDisabled();
  await page.keyboard.press("Escape");
  const discard = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
  const keep = discard.getByRole("button", { name: "계속 작성" });
  await expect(keep).toBeFocused();
  await keep.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("admin-new");
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await discard.getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toBeHidden();
  expect(api.writes()).toBe(0);
});

for (const size of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1280, height: 720 }]) {
  test(`강사 아이디 수정 중 재발급을 막고 저장한 아이디로 재발급한다 (${size.width}px)`, async ({ page }, info) => {
    await page.setViewportSize(size);
    const api = await managedApi(page);
    await openAccounts(page);
    await page.getByRole("navigation", { name: "계정 역할 필터" }).getByRole("button", { name: "강사", exact: true }).click();
    const manage = page.getByRole("button", { name: "추가 강사 계정 관리" });
    await manage.click();
    const dialog = page.getByRole("dialog", { name: "추가 강사", exact: true });
    const input = dialog.getByLabel("로그인 아이디");
    const reset = dialog.getByRole("button", { name: "임시 비밀번호 재발급" });
    const hint = dialog.getByText("아이디 변경을 저장한 뒤 재발급할 수 있어요.");
    await input.fill("teacher-new");
    await expect(reset).toBeDisabled();
    await expect(hint).toBeVisible();
    await expectDialogFitsViewport(page, dialog);
    const buttonBox = (await reset.boundingBox())!;
    const hintBox = (await hint.boundingBox())!;
    expect(buttonBox.height).toBeGreaterThanOrEqual(44);
    expect(hintBox.x).toBeCloseTo(buttonBox.x);
    expect(hintBox.y).toBeGreaterThanOrEqual(buttonBox.y + buttonBox.height);
    await page.screenshot({ path: info.outputPath(`edit-${size.width}.png`) });

    await input.fill(" TEACHER-OLD ");
    await expect(reset).toBeEnabled();
    await expect(hint).toBeHidden();
    expect(api.writes()).toBe(0);
    await input.fill("teacher-new");
    await dialog.getByRole("button", { name: "아이디 저장" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("table")).toContainText("teacher-new");
    await manage.click();
    await reset.click();
    const confirmation = page.getByRole("dialog", { name: "teacher-new 계정의 임시 비밀번호를 다시 발급할까요?" });
    await expect(confirmation.getByRole("button", { name: "취소" })).toBeFocused();
    await page.screenshot({ path: info.outputPath(`confirm-${size.width}.png`), animations: "disabled" });
    await confirmation.getByRole("button", { name: "재발급" }).click();
    await expect(page.getByRole("dialog", { name: "임시 비밀번호를 발급했습니다" }).getByText("teacher-new")).toBeVisible();
    expect(api.writes()).toBe(2);
  });
}

test("비밀번호 재발급은 기존 비밀번호 폐기 안내 후 한 번만 표시한다", async ({ page }) => {
  await managedApi(page); await openAccounts(page);
  await page.getByRole("navigation", { name: "계정 역할 필터" }).getByRole("button", { name: "강사", exact: true }).click();
  await page.getByRole("button", { name: "추가 강사 계정 관리" }).click();
  await expect(page.getByRole("dialog")).toContainText("기존 비밀번호와 로그인이 즉시 만료");
  await page.getByRole("button", { name: "임시 비밀번호 재발급", exact: true }).click();
  await page.getByRole("button", { name: "재발급", exact: true }).click();
  await expect(page.getByLabel("임시 비밀번호", { exact: true })).toHaveText("Generated123");
  await page.getByRole("button", { name: "확인 후 닫기" }).click();
  await expect(page.getByRole("table")).toContainText("첫 로그인 시 비밀번호 변경");
});

for (const size of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`계정 추가와 목록은 ${size.width}px에서 키보드로 접근하고 화면 안에 표시된다`, async ({ page }, info) => {
    await page.setViewportSize(size); await managedApi(page); await openAccounts(page);
    await page.getByRole("navigation", { name: "계정 역할 필터" }).getByRole("button", { name: "강사", exact: true }).click();
    await expect(page.getByRole("table")).toContainText("추가 강사");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const buttons = page.getByRole("navigation", { name: "계정 역할 필터" }).getByRole("button");
    const boxes = await Promise.all([0, 1, 2].map((i) => buttons.nth(i).boundingBox()));
    expect(new Set(boxes.map((box) => box?.y)).size).toBe(1);
    await page.screenshot({ path: info.outputPath(`accounts-${size.width}.png`), fullPage: true });
    await page.getByRole("button", { name: "계정 추가", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "계정 추가", exact: true });
    await dialog.getByLabel("계정 역할").selectOption("teacher");
    await expectDialogFitsViewport(page, dialog);
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await page.screenshot({ path: info.outputPath(`create-${size.width}.png`), fullPage: true });
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "계정 추가", exact: true })).toBeFocused();
  });
}

for (const loginId of ["admin", "young", "sample-student"]) {
  test(`${loginId} 일반 계정도 비밀번호 변경 URL에서 새 비밀번호를 설정한다`, async ({ page }) => {
    let changed = false;
    await page.route("**/api/v1/accounts/me/password", async (route) => {
      expect(route.request().postDataJSON()).toEqual({ currentPassword: "old-password", newPassword: "Changed12345" });
      changed = true; return route.fulfill({ status: 204, body: "" });
    });
    await page.goto("/login"); await loginWithCredentials(page, loginId);
    await page.goto("/change-password");
    await expect(page.getByRole("heading", { name: "비밀번호 변경", exact: true })).toBeVisible();
    await page.getByLabel("현재 비밀번호", { exact: true }).fill("old-password");
    await page.getByLabel("새 비밀번호", { exact: true }).fill("Changed12345");
    await page.getByLabel("새 비밀번호 확인", { exact: true }).fill("Changed12345");
    await page.getByRole("button", { name: "비밀번호 변경", exact: true }).click();
    await expect(page.getByRole("heading", { name: "로그인", exact: true })).toBeVisible();
    await expect(page.getByText("비밀번호를 변경했습니다. 새 비밀번호로 다시 로그인해 주세요.")).toBeVisible();
    expect(changed).toBe(true);
  });
}

for (const width of [1280, 768, 390]) {
  test(`학생 계정 생성 폼은 ${width}px에서 필드와 동작이 겹치지 않는다`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await managedApi(page);
    await openAccounts(page);
    await page.getByRole("button", { name: "계정 추가", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "계정 추가", exact: true });
    const student = dialog.getByRole("combobox", { name: "학생 검색" });
    await expect(student).toBeEnabled();
    const loginId = dialog.getByLabel("로그인 아이디");
    const a = await student.boundingBox();
    const b = await loginId.boundingBox();
    expect(a!.height).toBe(b!.height);
    expect(a!.y + a!.height).toBeLessThanOrEqual(b!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`student-account-${width}.png`), fullPage: true });
  });
}
