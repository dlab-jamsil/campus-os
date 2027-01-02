import { expect, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

for (const width of [390, 768, 1280]) {
  test(`수강 변경 이력 최신순 조회와 상세, 연속 조회 및 필터 초기화 ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    const calls: Record<string, string>[] = [];
    await page.route("**/api/v1/academic/enrollment-history/search", route => {
      const body = route.request().postDataJSON();
      calls.push(body);
      const items = Array.from({ length: body.cursor || body.student ? 1 : 30 }, (_, i) => ({
        key: String(body.cursor ? 31 : i), changedAt: "2026-12-10T01:02:00Z", student: body.cursor ? "마지막학생" : "예시학생" + (i + 1),
        className: "화요 스크래치 기초반", semester: "겨울학기", day: "TUESDAY", start: "16:00", actor: "테스트 관리자",
        action: i % 2 ? "ADD" : "REMOVE", effectiveDate: "2026-12-10", onRoster: true,
      }));
      return route.fulfill({ json: { items, nextCursor: items.length === 30 ? "older" : null } });
    });
    await page.goto("/operations");
    await loginAs(page, "관리자");
    await page.getByRole("button", { name: "수강 변경 이력" }).click();
    const panel = page.getByRole("region", { name: "수강 변경 이력" });
    await panel.getByText("자세히 보기").first().click();
    await expect(panel.getByText("테스트 관리자").first()).toBeVisible();
    expect(calls).toEqual([{}]);
    await expect(panel.getByText(/포함됨/).first()).toBeVisible();
    await page.screenshot({ path: info.outputPath(`history-${width}.png`) });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await panel.getByText("접기").first().click();
    await panel.getByText("자세히 보기").last().scrollIntoViewIfNeeded();
    await expect(panel.locator("summary").filter({ hasText: "마지막학생" })).toBeVisible();
    expect(calls[1]).toEqual({ cursor: "older" });
    await panel.getByText("필터").click();
    await panel.getByLabel("학생 이름").fill("예시");
    await panel.getByRole("button", { name: "조회" }).click();
    await expect(panel.getByText("자세히 보기")).toHaveCount(1);
    expect(calls[2]).toEqual({ student: "예시" });
    await panel.getByRole("button", { name: "초기화" }).click();
    await expect(panel.getByText("자세히 보기")).toHaveCount(30);
  });
}
test("강사에게 수강 변경 이력을 표시하지 않는다", async ({ page }) => {
  await page.goto("/operations");
  await loginWithCredentials(page, "young");
  await expect(page.getByLabel("운영기록 날짜")).toBeVisible();
  await expect(page.getByRole("button", { name: "수강 변경 이력" })).toHaveCount(0);
});
