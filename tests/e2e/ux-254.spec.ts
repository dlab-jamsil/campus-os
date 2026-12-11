import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("390px 홈 지표 셋은 한 줄에 표시하고 학생 필터는 두 칸을 유지한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto("/"); await loginAs(page, "관리자");
  const metrics = page.getByRole("region", { name: /운영 현황/ }).getByRole("button");
  await expect(metrics).toHaveCount(3);
  const boxes = await metrics.evaluateAll(buttons => buttons.map(button => {
    const { top, bottom, right, left } = button.getBoundingClientRect();
    return { top, bottom, right, left };
  }));
  expect(boxes[0].top).toBe(boxes[2].top);
  expect(boxes[0].bottom).toBe(boxes[2].bottom);
  expect(boxes[1].left).toBeCloseTo(boxes[0].right, 0);
  expect(boxes[2].left).toBeCloseTo(boxes[1].right, 0);
  await page.goto("/students");
  const grade = await page.getByLabel("학년 필터").boundingBox(); const status = await page.getByLabel("학생 상태 필터").boundingBox();
  expect(Math.abs(grade!.y - status!.y)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
