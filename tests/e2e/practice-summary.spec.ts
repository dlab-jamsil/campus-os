import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

const endpoint = "**/api/v1/students/*/practice-summary?*";
const sample = { solvedCount: 4, attemptCount: 9, passCount: 5, activeMs: 240000, learningScore: 40, maxScore: 100, policyVersion: "v1" };
const profile = "/students?student=4&view=profile";

for (const width of [390, 768, 1280]) test(`${width}px 학생 홈에서 본인 연습 기록을 조회한다`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  const paths: string[] = [];
  await page.route(endpoint, route => {
    paths.push(new URL(route.request().url()).pathname);
    return route.fulfill({ json: sample });
  });
  await page.goto("/dashboard");
  await loginAs(page, "샘플학생01");
  const panel = page.getByRole("region", { name: "Python 연습" });
  await expect(panel).toContainText("40 / 100점");
  for (const text of ["4개", "9회", "4분"]) await expect(panel).toContainText(text);
  expect([...new Set(paths)]).toEqual(["/api/v1/students/4/practice-summary"]);
  await panel.scrollIntoViewIfNeeded();
  expect(await panel.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`summary-${width}.png`) });
});

test("관리자가 학생 상세에서 실패한 조회를 다시 시도하고 빈 기록을 확인한다", async ({ page }) => {
  let failed = true;
  await page.route(endpoint, route => failed ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: {
    solvedCount: 0, attemptCount: 0, passCount: 0, activeMs: 0, learningScore: null, maxScore: null, policyVersion: null,
  } }));
  await page.goto(profile);
  await loginAs(page, "관리자");
  const panel = page.getByRole("region", { name: "Python 연습" });
  await expect(panel).toContainText("불러오지 못했습니다");
  failed = false;
  await panel.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(panel).toContainText("연습한 기록이 없습니다");
});

for (const status of [403, 404]) test(`학생 상세에서 ${status} 응답은 연습 기록을 숨긴다`, async ({ page }) => {
  await page.route(endpoint, route => route.fulfill({ status, json: {} }));
  const response = page.waitForResponse(endpoint);
  await page.goto(profile);
  await loginAs(page, "관리자");
  expect((await response).status()).toBe(status);
  await expect(page.getByRole("tablist", { name: "학생 프로필 탭" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Python 연습" })).toHaveCount(0);
});

test("다른 학생을 선택하면 목록에서는 조회하지 않고 해당 프로필에서만 다시 조회한다", async ({ page }) => {
  await installAuthMock(page, { includeSecondStudent: true });
  const paths: string[] = [];
  await page.route(endpoint, route => {
    const path = new URL(route.request().url()).pathname;
    paths.push(path);
    return route.fulfill({ json: { ...sample, learningScore: path.includes("/4/") ? 40 : 80 } });
  });
  await page.goto(profile);
  await loginAs(page, "관리자");
  const panel = page.getByRole("region", { name: "Python 연습" });
  await expect(panel).toContainText("40 / 100점");
  await page.getByRole("button", { name: "학생 목록", exact: true }).click();
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /이서윤/ }).click();
  const open = page.getByRole("link", { name: "프로필", exact: true });
  await expect(open).toBeVisible();
  expect(paths.some(path => path.includes("/5/"))).toBe(false);
  await open.click();
  await expect(panel).toContainText("80 / 100점");
  await expect(panel).not.toContainText("40 / 100점");
});
