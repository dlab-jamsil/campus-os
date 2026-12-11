import { expect, test } from "@playwright/test";

for (const width of [1280, 768, 390]) {
  test(`공통 인증 폼은 ${width}px에서 오류와 키보드 초점을 유지한다`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("**/api/v1/auth/login", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 200));
      await route.fulfill({ status: 401, json: { message: "invalid credentials" } });
    });
    await page.goto("/login");
    const username = page.getByRole("textbox", { name: "아이디", exact: true });
    const password = page.getByLabel("비밀번호", { exact: true });
    const submit = page.getByRole("button", { name: "로그인", exact: true });
    await expect(page.getByRole("heading", { name: "로그인", exact: true })).toHaveCSS("font-size", "24px");
    await expect(username).toHaveCSS("border-radius", "6px");
    await expect(submit).toHaveCSS("border-radius", "6px");
    for (const control of [username, password, submit]) {
      const box = await control.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    }
    const first = await username.boundingBox();
    const second = await password.boundingBox();
    expect(second!.y).toBeGreaterThan(first!.y + first!.height);
    await username.fill("공통스타일검증용긴아이디");
    await page.keyboard.press("Tab");
    await expect(password).toBeFocused();
    await expect(password).toHaveCSS("outline-style", "solid");
    await password.fill("incorrect-password");
    await submit.click();
    await expect(page.getByRole("alert")).toHaveText("아이디 또는 비밀번호를 확인해 주세요.");
    await expect(page.getByRole("button", { name: "다시 로그인" })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`login-${width}.png`), fullPage: true });
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
