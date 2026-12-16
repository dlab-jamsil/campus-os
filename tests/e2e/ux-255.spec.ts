import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("확인할 기록이 없고 피드백이 남으면 강사 홈은 피드백부터 보여준다", async ({ page }) => {
  await page.route("**/api/v1/operation-logs?*", (route) => route.fulfill({ json: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } }));
  await page.goto("/"); await loginAs(page, "Young 강사");
  await expect(page.getByRole("tab", { name: /담당 학생 피드백/ })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: /확인할 기록/ }).click();
  await expect(page.getByRole("tab", { name: /확인할 기록/ })).toHaveAttribute("aria-selected", "true");
});
test("학생 이어하기 카드에 과정과 반 문맥이 표시된다", async ({ page }) => {
  await page.goto("/"); await loginAs(page, "샘플학생01");
  await expect(page.getByText("Python C1 · 토요 파이썬", { exact: true })).toBeVisible();
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) test(`${viewport.width}px 강사 홈은 내 수업 바로 다음에 오늘 공유된 내용을 보여주고 내 업무와 공지는 보조 영역에 둔다`, async ({ page }) => {
  await page.setViewportSize(viewport);
  await page.clock.setFixedTime(new Date("2026-08-25T11:00:00+09:00"));
  await page.goto("/"); await loginAs(page, "Young 강사");
  const agenda = page.getByRole("heading", { level: 2, name: "내 수업" });
  const tasks = page.getByRole("tablist", { name: "내 업무" });
  const notices = page.getByRole("heading", { name: "공지사항" });
  const shared = page.getByRole("heading", { name: "오늘 공유된 내용" });
  await expect(tasks).toBeVisible();
  await expect(page.getByRole("button", { name: "수업 관리", exact: true })).toBeVisible();
  const line = page.getByRole("region", { name: "2026 가을학기 학기 노선" });
  await expect(line.locator("time")).toHaveCount(11);
  await expect(line.locator('li[aria-current="step"] time')).toHaveText("8/22");
  await expect(line.locator('li[aria-current="step"]')).toBeInViewport();
  const dates = (await line.boundingBox())!;
  expect(dates.y + dates.height).toBeLessThan((await agenda.boundingBox())!.y);
  await expect(page.getByText(/2026-08-24 ~ 2026-08-30/)).toHaveCount(0);
  // 기본 수업일에서는 같은 날짜로 돌아가는 버튼을 숨긴다.
  await expect(page.getByRole("button", { name: "오늘·다음 수업", exact: true })).toHaveCount(0);
  const y = async (locator: typeof tasks) => (await locator.boundingBox())!.y;
  expect(await y(shared)).toBeGreaterThan(await y(agenda));
  expect(await y(notices)).toBeLessThan(await y(tasks));
  if (viewport.width >= 1120) {
    expect(Math.abs(await y(notices) - await y(agenda))).toBeLessThan(40);
    expect(await y(shared)).toBeLessThan(viewport.height);
  } else {
    expect(await y(tasks)).toBeGreaterThan(await y(shared));
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
