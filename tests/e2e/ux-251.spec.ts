import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("실행 가능한 코드 버튼은 읽을 수 있는 대비와 키보드 초점을 제공한다", async ({ page }) => {
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "샘플학생01");
  const button = page.getByLabel("Python 코드 실행기").first().getByRole("button", { name: "실행", exact: true });
  await expect(button).toBeEnabled();
  const contrast = await button.evaluate((element) => {
    const style = getComputedStyle(element);
    const luminance = (color: string) => color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map((v) => v / 255).map((v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
    const a = luminance(style.color), b = luminance(style.backgroundColor); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  });
  expect(contrast).toBeGreaterThanOrEqual(4.5);
  await button.focus(); await expect(button).toBeFocused();
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});
