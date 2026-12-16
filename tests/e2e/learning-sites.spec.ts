import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const width of [1280, 768, 390]) test(`${width}px 학생이 학습 사이트를 새 탭으로 열고 교안 목록을 유지한다`, async ({ page, context }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await context.route("https://code.example.test/", route => route.fulfill({ body: "실습" }));
  await page.route("https://code.example.test/mark.svg", route => route.fulfill({
    contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle r="12" cx="12" cy="12"/></svg>',
  }));
  await page.route("https://quiz.example.test/favicon.ico", route => route.abort());
  await page.goto("/lessons");
  await loginAs(page, "샘플학생01");
  const sites = page.getByRole("navigation", { name: "학습 사이트 바로가기" });
  const code = sites.getByRole("link", { name: /코딩 실습.*새 탭/ });
  const quiz = sites.getByRole("link", { name: /문제 풀이/ });
  await expect(code.locator("img")).toHaveCSS("opacity", "1");
  await expect(quiz.locator("img")).toHaveCSS("opacity", "0");
  await expect(quiz).toHaveAttribute("href", "https://quiz.example.test/");
  const [a, b] = await sites.getByRole("link").evaluateAll(links => links.map(link => link.getBoundingClientRect()));
  expect(a.height).toBeGreaterThanOrEqual(44);
  expect(b.right).toBeLessThanOrEqual(width);
  expect(b.height).toBe(a.height);
  if (width === 390) expect(b.top).toBeGreaterThan(a.bottom);
  else expect(b.top).toBe(a.top);
  await code.focus();
  const popup = page.waitForEvent("popup");
  await page.keyboard.press("Enter");
  const tab = await popup;
  await expect(tab).toHaveURL("https://code.example.test/");
  await tab.close();
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await expect(sites).toHaveCount(0);
});

test("배정된 교안이 없는 학생도 학습 사이트를 연다", async ({ page }) => {
  await page.route(/\/(lessons|lesson-collections)(\?.*)?$/, route => route.request().resourceType() === "document"
    ? route.fallback() : route.fulfill({ json: { content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 } }));
  await page.goto("/lessons");
  await loginAs(page, "샘플학생01");
  await expect(page.getByText("등록된 교안이 없습니다.")).toBeVisible();
  await expect(page.getByRole("link", { name: /코딩 실습/ })).toBeVisible();
});

test("강사 교안 관리에는 학생 바로가기가 없다", async ({ page }) => {
  await page.goto("/lessons");
  await loginAs(page, "Young 강사");
  await expect(page.getByTestId("lesson-library")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "학습 사이트 바로가기" })).toHaveCount(0);
});
