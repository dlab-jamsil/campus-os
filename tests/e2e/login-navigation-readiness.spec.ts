import { expect, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

for (const method of ["개발용 계정", "아이디 입력"] as const) {
  test(`${method} 로그인 응답이 늦어도 다음 URL 이동 전에 세션을 준비한다`, async ({ page }) => {
    await page.route("**/api/v1/auth/login", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      await route.fallback();
    });
    await page.goto("/login");
    if (method === "개발용 계정") await loginAs(page, "샘플학생01");
    else await loginWithCredentials(page, "sample-student");

    await page.goto("/lessons?lesson=201");
    await expect(page).toHaveURL(/\/lessons\?collection=601&chapter=201&page=401$/);
    await expect(page.getByLabel("Python 코드 실행기").first()).toBeVisible();
  });
}
