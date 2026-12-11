import { expect, test } from "@playwright/test";
import { relayKcfRequest } from "../../functions/collector/kcf/[[path]].js";

test("한국코드페어 공지를 직접 열면 외부 HTML을 첨부로 받는다", async ({ page }) => {
  const html = "<!doctype html><script>document.title = 'external script ran'</script>";
  await page.route("**/collector/kcf/notices", async (route) => {
    const response = await relayKcfRequest(new Request(route.request().url()), async () =>
      new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } }),
    );
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
  await page.route("**/test-relay-link", (route) => route.fulfill({
    contentType: "text/html; charset=utf-8",
    body: '<title>Campus</title><a href="/collector/kcf/notices">공지</a>',
  }));
  await page.goto("/test-relay-link");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "공지" }).click();
  expect(await (await download).failure()).toBeNull();
  await expect(page).toHaveTitle("Campus");
});
