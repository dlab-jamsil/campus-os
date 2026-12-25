import { showReaderPane } from "./support/lesson-reader-pane";
import type { Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

const lessonUrl = "/lessons?collection=601&chapter=201&page=401";
const runtime = (available = true) => [{ version: "2026-09-01", language: "python", mode: "execution", available, failureCode: available ? null : "RUNTIME_UNAVAILABLE", limits: {} }];
const navigate = (page: Page, url: string) => page.evaluate(url => { history.pushState({}, "", url); window.dispatchEvent(new PopStateEvent("popstate")); }, url);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test("로그인 후 실행 환경을 준비하고 이동 중 요청과 최근 결과를 재사용한다", async ({ page }) => {
  let calls = 0; let lessonCalls = 0;
  const gate = deferred();
  page.on("request", request => { if (new URL(request.url()).pathname === "/api/v1/lessons") lessonCalls++; });
  await page.route("**/api/v1/lesson-code-runtimes", async route => { calls++; await gate.promise; await route.fulfill({ json: runtime() }); });
  await page.goto("/dashboard"); await loginAs(page, "관리자");
  await expect(page.getByRole("link", { name: "시간표 보기", exact: true })).toBeVisible();
  await expect.poll(() => calls).toBe(1);
  expect(lessonCalls).toBe(0);
  await navigate(page, lessonUrl);
  await expect(page.getByRole("region", { name: "교안 설명", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeDisabled();
  await navigate(page, "/dashboard"); await navigate(page, lessonUrl);
  await expect(page.getByRole("region", { name: "교안 설명", exact: true })).toBeVisible();
  expect(calls).toBe(1);
  gate.resolve();
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
  await navigate(page, "/dashboard"); await navigate(page, lessonUrl);
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
  expect(calls).toBe(1);
  await page.clock.setFixedTime(Date.now() + 61_000);
  await navigate(page, "/dashboard"); await navigate(page, lessonUrl);
  await expect.poll(() => calls).toBe(2);
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
});

for (const width of [1280, 768, 390]) test(`${width}px 코드 모듈과 서버 연결을 기다리는 동안 본문과 페이지 이동을 제공한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  const moduleGate = deferred(); const runtimeGate = deferred();
  await page.route("**/src/features/lessons/LessonCodeWorkspace.tsx*", async route => { await moduleGate.promise; await route.continue(); });
  await page.route("**/api/v1/lesson-code-runtimes", async route => { await runtimeGate.promise; await route.fulfill({ json: runtime() }); });
  await page.goto(lessonUrl); await loginAs(page, "관리자");
  const body = page.getByRole("region", { name: "교안 설명", exact: true });
  await expect(body).toContainText("class는 객체를 만들기 위한 설계도입니다.");
  const bounds = await body.boundingBox(); expect(bounds!.width).toBeGreaterThan(width === 1280 ? 250 : 200);
  await showReaderPane(page);
  await expect(page.getByRole("status").filter({ hasText: "코드 편집기를 준비하고 있습니다…" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `.impeccable/review/startup-pending-${width}.png`, animations: "disabled" });
  await page.getByRole("button", { name: "다음 페이지", exact: true }).click();
  await expect(page.getByRole("region", { name: "교안 설명" }).getByRole("heading", { name: "생성자와 self", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "이전 페이지", exact: true }).click();
  await expect(body).toContainText("class는 객체를 만들기 위한 설계도입니다.");
  await showReaderPane(page);
  moduleGate.resolve();
  await expect(page.getByRole("textbox", { name: "실행할 Python 코드", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeDisabled();
  runtimeGate.resolve();
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
  await page.screenshot({ path: `.impeccable/review/startup-ready-${width}.png`, animations: "disabled" });
  if (await page.getByRole("button", { name: "목차 열기", exact: true }).isVisible()) await page.getByRole("button", { name: "목차 열기", exact: true }).click();
  await page.getByRole("navigation", { name: "교안 챕터와 페이지" }).getByRole("button", { name: /2.*생성자와 self/ }).click();
  await expect(page.getByRole("region", { name: "교안 설명" }).getByRole("heading", { name: "생성자와 self", exact: true })).toBeVisible();
});

test("실행 환경 준비가 실패해도 교안을 읽고 실행 영역에서 재시도한다", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/v1/lesson-code-runtimes", route => ++calls === 1 ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: runtime() }));
  await page.goto(lessonUrl); await loginAs(page, "관리자");
  await expect(page.getByRole("region", { name: "교안 설명", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "실행기 다시 확인", exact: true }).click();
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeEnabled(); expect(calls).toBe(2);
});

test("편집 권한 없는 직원도 교안을 열 수 있고 로그인 시 실행 환경을 준비하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { capabilities: [] });
  let calls = 0;
  await page.route("**/api/v1/lesson-code-runtimes", route => { calls++; return route.fulfill({ json: runtime() }); });
  await page.goto("/dashboard"); await loginWithCredentials(page, "staff");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "페이지 탐색" }).getByRole("link", { name: "교안/자료" })).toBeVisible();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(calls).toBe(0);
  await page.getByRole("navigation", { name: "페이지 탐색" }).getByRole("link", { name: "교안/자료" }).click();
  await expect(page).toHaveURL(/\/lessons/);
  await expect(page.getByRole("button", { name: "교안 추가" })).toHaveCount(0);
});

test("로그아웃 전 늦은 준비 응답이 다음 계정의 실행 상태를 덮어쓰지 않는다", async ({ page }) => {
  let calls = 0; const gate = deferred();
  await page.route("**/api/v1/lesson-code-runtimes", async route => {
    calls++;
    if (calls === 1) { await gate.promise; await route.fulfill({ json: runtime(true) }); }
    else await route.fulfill({ json: runtime(false) });
  });
  await page.goto("/dashboard"); await loginAs(page, "관리자"); await expect.poll(() => calls).toBe(1);
  await page.getByRole("button", { name: /캠퍼스 관리자/ }).last().click();
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await loginAs(page, "샘플학생01"); await expect.poll(() => calls).toBe(2);
  await navigate(page, lessonUrl);
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeDisabled();
  gate.resolve();
  await expect(page.getByRole("region", { name: "터미널", exact: true })).toContainText("코드 실행기에 연결할 수 없습니다.");
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeDisabled();
});

test("비밀번호를 먼저 변경해야 하는 계정에는 실행 준비 요청을 보내지 않는다", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/v1/auth/login", route => route.fulfill({ json: { accessToken: "access-admin-1", refreshToken: "refresh-admin-1", tokenType: "Bearer", expiresIn: 3600, passwordChangeRequired: true } }));
  await page.route("**/api/v1/accounts/me", route => route.fulfill({ json: { id: 1, campusId: 1, loginId: "admin", displayName: "캠퍼스 관리자", role: "ADMIN", status: "ACTIVE", capabilities: [], studentId: null, active: true, locked: false, temporaryPassword: true } }));
  await page.route("**/api/v1/lesson-code-runtimes", route => { calls++; return route.fulfill({ json: runtime() }); });
  await page.goto("/dashboard"); await loginAs(page, "관리자");
  await expect(page.getByLabel("새 비밀번호", { exact: true })).toBeVisible();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(calls).toBe(0);
});

test("오래된 실행 환경을 다시 확인해도 작성한 코드와 편집기 노드는 유지한다", async ({ page }) => {
  let calls = 0; const gate = deferred();
  await page.route("**/api/v1/lesson-code-runtimes", async route => {
    if (++calls === 2) { await gate.promise; return route.fulfill({ status: 503, json: {} }); }
    return route.fulfill({ json: [{ ...runtime()[0], interactive: true }] });
  });
  await page.goto(lessonUrl); await loginAs(page, "관리자");
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
  const editor = page.getByRole("textbox", { name: "실행할 Python 코드", exact: true });
  await editor.fill('print("준비 중에도 유지")');
  await editor.evaluate(element => { element.setAttribute("data-preserved-editor", "true"); });
  await page.clock.setFixedTime(Date.now() + 61_000);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect.poll(() => calls).toBe(2);
  await expect(editor).toHaveAttribute("data-preserved-editor", "true");
  gate.resolve();
  await expect(page.getByRole("button", { name: "실행기 다시 확인", exact: true })).toBeVisible();
  await expect(editor).toHaveAttribute("data-preserved-editor", "true");
  await expect(editor).toContainText('print("준비 중에도 유지")');
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "실행기 다시 확인", exact: true }).click();
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
  await expect(editor).toHaveAttribute("data-preserved-editor", "true");
});

const workspaceModule = "**/src/features/lessons/LessonCodeWorkspace.tsx*";

test("코드 모듈 다운로드가 한 번 실패하면 새로고침 없이 실행기를 연다", async ({ page }) => {
  let requests = 0;
  await page.route(workspaceModule, route => ++requests === 1 ? route.abort() : route.continue());
  await page.goto(lessonUrl); await loginAs(page, "관리자");
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
  expect(requests).toBe(2);
  await expect(page.getByRole("button", { name: "페이지 새로고침", exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "교안 설명", exact: true })).toContainText("class는 객체를 만들기 위한 설계도입니다.");
});

test("코드 모듈 다운로드가 두 번 실패해도 본문을 유지하고 새로고침으로 복구한다", async ({ page }) => {
  let requests = 0;
  await page.route(workspaceModule, route => ++requests <= 2 ? route.abort() : route.continue());
  await page.goto(lessonUrl); await loginAs(page, "관리자");
  const reload = page.getByRole("button", { name: "페이지 새로고침", exact: true });
  await expect(reload).toBeVisible();
  expect(requests).toBe(2);
  await expect(page.getByRole("region", { name: "교안 설명", exact: true })).toContainText("class는 객체를 만들기 위한 설계도입니다.");
  const [moduleResponse] = await Promise.all([
    page.waitForResponse(workspaceModule),
    reload.click(),
  ]);
  expect(moduleResponse.ok()).toBe(true);
  await expect(page.getByRole("button", { name: "실행", exact: true })).toBeEnabled({ timeout: 15_000 });
});
