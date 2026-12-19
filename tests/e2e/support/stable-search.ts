import { expect, type Page } from "@playwright/test";

export async function checkStableSearch(page: Page, label: string, filter: string, endpoint: string) {
  await expect(page.locator("html")).toHaveCSS("scrollbar-gutter", "stable");
  const input = page.getByLabel(label, { exact: true });
  const select = page.getByLabel(filter, { exact: true });
  await input.focus();
  const boxes = async () => Promise.all([input.boundingBox(), select.boundingBox()]);
  const initial = await boxes();
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const matches = (url: URL) => url.pathname.endsWith(endpoint) && url.searchParams.has("keyword");
  await page.route(matches, async route => { await held; await route.fallback(); }, { times: 1 });
  const requested = page.waitForRequest(request => matches(new URL(request.url())));
  await input.fill("샘플");
  await requested;
  try {
    await expect(page.getByText("검색 중", { exact: true })).toBeVisible();
    await expect(input).toBeFocused();
    expect(await boxes()).toEqual(initial);
  } finally { release(); }
  await expect(page.getByText("검색 중", { exact: true })).toHaveCount(0);
  expect(await boxes()).toEqual(initial);
  await expect(input).toBeFocused();
}
