import { chromium } from "@playwright/test";

const frontendUrl = process.env.FRONTEND_URL ?? "http://127.0.0.1:4173";
const accounts = [
  { loginId: "admin", displayName: "캠퍼스 관리자" },
  { loginId: "young", displayName: "Young" },
  { loginId: "sample-student", displayName: "샘플학생01" },
];

const browser = await chromium.launch();
try {
  for (const account of accounts) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`${frontendUrl}/schedule`);
    await page.getByLabel("아이디", { exact: true }).fill(account.loginId);
    await page.getByLabel("비밀번호", { exact: true }).fill("demo");
    await page.getByRole("button", { name: "로그인", exact: true }).click();
    await page.locator("button[aria-expanded]").filter({ hasText: account.displayName }).waitFor();

    const refreshBeforeReload = await page.evaluate(() => sessionStorage.getItem("campus-os.session.refresh-token"));
    if (!refreshBeforeReload) throw new Error(`${account.loginId}: login did not persist a refresh token.`);

    await page.reload();
    await page.locator("button[aria-expanded]").filter({ hasText: account.displayName }).waitFor();
    const refreshAfterReload = await page.evaluate(() => sessionStorage.getItem("campus-os.session.refresh-token"));
    if (!refreshAfterReload || refreshAfterReload === refreshBeforeReload) {
      throw new Error(`${account.loginId}: reload did not rotate the refresh token.`);
    }

    await page.locator("button[aria-expanded]").filter({ hasText: account.displayName }).click();
    await page.getByRole("button", { name: "로그아웃", exact: true }).click();
    await page.getByRole("heading", { name: "로그인", exact: true }).waitFor();
    const refreshAfterLogout = await page.evaluate(() => sessionStorage.getItem("campus-os.session.refresh-token"));
    if (refreshAfterLogout) throw new Error(`${account.loginId}: logout left a refresh token behind.`);

    await page.reload();
    await page.getByRole("heading", { name: "로그인", exact: true }).waitFor();
    await context.close();
  }
} finally {
  await browser.close();
}

console.log("Live auth UI smoke passed for admin, young and sample-student.");
