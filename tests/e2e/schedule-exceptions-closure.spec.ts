import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test.beforeEach(async ({ page }) => {
  // 서울 기준 2026-08-29(토) 10:30. 이번 주는 8/24–8/30이다.
  await page.clock.setFixedTime(new Date("2026-08-29T01:30:00Z"));
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px에서 현재 시각 줄을 강조하고 이번 주 보강·휴강을 읽는다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.unroute("**/api/v1/**");
    const mock = await installAuthMock(page, { includeMakeupSession: true });
    await page.goto("/schedule");
    await loginAs(page, "관리자");
    await page.getByRole("button", { name: "토요일", exact: true }).click();

    if (viewport.width === 390) await page.getByRole("button", { name: "학기·보기 설정" }).click();
    await page.getByRole("button", { name: "강의실별", exact: true }).click();
    const board = page.getByRole("region", { name: /토요일 강의실별 시간표/ });
    if (viewport.width === 390) {
      await expect(board.locator('[data-filled="true"] [role="group"] > strong:visible').filter({ hasText: "지금" }).first()).toBeVisible();
      await page.getByRole("button", { name: "전체 표 보기" }).click();
      await expect(page.getByRole("dialog")).toBeHidden();
    }
    const nowTime = board.locator('[aria-current="time"]');
    await expect(nowTime).toHaveCount(1);
    await expect(nowTime).toContainText("10:00 ~ 12:00");
    await expect(nowTime).toContainText("지금");
    // 같은 줄의 칸은 위쪽 정렬과 높이가 시간 칸과 같아야 한다.
    const nowCells = board.locator('[data-now="true"]');
    expect(await nowCells.count()).toBeGreaterThan(1);
    const timeBox = (await nowTime.boundingBox())!;
    const cellBox = (await nowCells.nth(1).boundingBox())!;
    expect(Math.abs(timeBox.y - cellBox.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(timeBox.height - cellBox.height)).toBeLessThanOrEqual(1);
    const shadow = await nowTime.evaluate((element) => getComputedStyle(element).boxShadow);
    expect(shadow).toContain("rgb(232, 68, 32)");

    await page.getByRole("button", { name: "보강·휴강", exact: true }).click();
    const list = page.getByRole("region", { name: "이번 주 보강·휴강" });
    await expect(list).toContainText("8/24(월)–8/30(일) · 2건");
    const items = list.getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText("8/27(목)");
    await expect(items.nth(0)).toContainText("보강");
    await expect(items.nth(0)).toContainText("LAB 2");
    await expect(items.nth(1)).toContainText("8/29(토)");
    await expect(items.nth(1)).toContainText("휴강");
    // 목록은 조회에 집중하고 변경 동작은 회차 상세에서 제공한다.
    await expect(list.getByRole("button", { name: /등록|저장/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "강의실별" })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);

    await items.nth(1).getByRole("button").click();
    await expect(page.getByRole("dialog")).toContainText("토요 파이썬");
    expect(mock.getScheduleMutations()).toEqual([]);
  });
}

test("관리자는 편집 패널에서 영향 숫자를 확인하고 반을 폐강하며 충돌은 다시 계산한다", async ({ page }) => {
  const mock = await installAuthMock(page);
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await page.getByRole("group", { name: "토요 파이썬 수업", exact: true }).getByRole("button").filter({ hasText: "토요 파이썬" }).click();
  const panel = page.getByRole("complementary", { name: "학기 수업 패널" });

  let deletes = 0;
  await page.route("**/api/v1/academic/classes/46007", async (route, request) => {
    if (request.method() !== "DELETE") return route.fallback();
    deletes += 1;
    if (deletes === 1) return route.fulfill({ status: 409, json: { message: "다른 관리자가 먼저 수정했습니다." } });
    if (deletes === 2) return route.fulfill({ status: 500, json: { message: "잠시 후 다시 시도해 주세요." } });
    return route.fallback();
  });

  await panel.getByRole("button", { name: "반 폐강", exact: true }).click();
  const confirm = panel.getByRole("region", { name: "반 폐강 확인" });
  await expect(confirm).toContainText("토요 파이썬 반을 폐강할까요?");
  // 8/29 기준 남은 SCHEDULED 회차는 9/5 하나, 활성 수강생은 1명이다.
  await expect(confirm).toContainText("남은 회차 1회를 휴강으로 바꿉니다.");
  await expect(confirm).toContainText("수강생 1명의 수강을 철회합니다.");
  await expect(confirm).toContainText("지난 출결·수업 기록은 그대로 남습니다.");
  await expect(panel.getByRole("button", { name: "닫기" })).toBeEnabled();

  await confirm.getByRole("button", { name: "반 폐강", exact: true }).click();
  await expect(confirm.getByRole("status")).toContainText("최신 정보로 다시 계산했으니");
  await confirm.getByRole("button", { name: "반 폐강", exact: true }).click();
  await expect(confirm.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("button").filter({ hasText: "토요 파이썬" }).first()).toBeVisible();
  await confirm.getByRole("button", { name: "다시 시도" }).click();

  await expect(page.getByText("토요 파이썬 반을 폐강했습니다. 지난 출결·수업 기록은 그대로 남습니다.")).toBeVisible();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("button").filter({ hasText: "토요 파이썬" })).toHaveCount(0);
  expect(deletes).toBe(3);
  expect(mock.getScheduleMutations()).toContainEqual({ path: "/api/v1/academic/classes/46007", body: { version: 3 } });
});

test("강사 화면에는 반 폐강 버튼이 없다", async ({ page }) => {
  await page.goto("/schedule");
  await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await expect(page.getByRole("button", { name: "반 폐강" })).toHaveCount(0);
});
