import { expect, test } from "./support/core-flow-fixture";

test("느린 첫 로그인은 중복 제출 없이 기다린 뒤 원래 화면으로 진입한다", async ({ page }) => {
  await page.clock.install();
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => { release = resolve; });
  let requests = 0;
  await page.route("**/api/v1/auth/login", async (route) => {
    requests += 1;
    await waiting;
    await route.fallback();
  });
  await page.goto("/students");
  await page.getByLabel("아이디", { exact: true }).fill("admin");
  await page.getByLabel("비밀번호", { exact: true }).fill("demo");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect.poll(() => requests).toBe(1);
  await page.clock.runFor(11_000);
  await expect(page.getByRole("status")).toHaveText(/서버 응답을 기다리고 있습니다/);
  await expect(page.getByRole("button", { name: "로그인 중…", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "로그인 중…", exact: true }).press("Enter");
  expect(requests).toBe(1);
  for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await expect(page.getByRole("status")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/login-waiting-${viewport.width}.png` });
  }
  release();
  await expect(page.getByRole("heading", { name: "재원생 목록", exact: true })).toBeVisible();
});

test("시간 초과 뒤 입력을 보존하고 명시적인 재시도로 로그인한다", async ({ page }) => {
  await page.clock.install();
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => { release = resolve; });
  let requests = 0;
  await page.route("**/api/v1/auth/login", async (route) => {
    requests += 1;
    if (requests === 1) { await waiting; await route.abort().catch(() => undefined); }
    else await route.fallback();
  });
  await page.goto("/");
  await page.getByLabel("아이디", { exact: true }).fill("admin");
  await page.getByLabel("비밀번호", { exact: true }).fill("demo");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect.poll(() => requests).toBe(1);
  await page.clock.runFor(45_100);
  await expect(page.getByRole("alert")).toHaveText(/서버 응답이 늦어 로그인을 완료하지 못했습니다/);
  await expect(page.getByLabel("아이디", { exact: true })).toHaveValue("admin");
  await expect(page.getByLabel("비밀번호", { exact: true })).toHaveValue("demo");
  expect(requests).toBe(1);
  await page.getByRole("button", { name: "다시 로그인", exact: true }).click();
  await expect(page.getByRole("link", { name: "대시보드", exact: true })).toBeVisible();
  expect(requests).toBe(2);
  release();
});
