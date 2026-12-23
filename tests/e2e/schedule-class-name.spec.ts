import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

for (const width of [1280, 768, 390]) {
  test(`${width}px에서 반 이름만 변경하고 오늘 수업과 요일 시간표에 반영한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : 844 });
    await page.clock.setFixedTime(new Date("2026-08-21T17:00:00Z"));
    await page.unroute("**/api/v1/**");
    const mock = await installAuthMock(page);
    await page.goto("/schedule");
    await loginAs(page, "관리자");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await button("토요일").click();
    await page.getByRole("group", { name: "토요 파이썬 수업" }).getByRole("button").filter({ hasText: "토요 파이썬" }).click();
    await button("수업 이름·단계 변경").click();
    const dialog = page.getByRole("dialog", { name: "수업 이름·단계 변경" });
    const field = dialog.getByRole("textbox");
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("토요 파이썬");
    await field.fill("  ");
    await expect(dialog.getByRole("button", { name: "저장" })).toBeDisabled();
    await field.fill(" 토요 심화 ");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await field.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("group", { name: "토요 심화 수업" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "토요 심화" })).toBeVisible();
    await page.getByRole("tab", { name: "오늘 수업" }).click();
    await page.getByRole("group", { name: "토요 심화 수업" }).getByRole("button", { name: "수업 이름·단계 변경" }).click();
    await expect(field).toHaveValue("토요 심화");
    await field.fill("취소할 이름");
    await dialog.getByRole("button", { name: "취소" }).click();
    await expect(dialog).toBeHidden();
    expect(mock.getScheduleMutations()).toEqual([{ path: "/api/v1/academic/classes/46007", body: {
      name: "토요 심화", courseId: 71, learningStageId: 91, semesterId: 101, instructorId: 2,
      dayOfWeek: "SATURDAY", startTime: "10:00:00", room: "LAB 1", version: 3,
    } }]);
  });
}

test("수업 카드를 눌러 연 회차 상세에서도 반 이름을 변경한다", async ({ page }) => {
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await page.getByRole("group", { name: "토요 파이썬 수업" }).getByRole("button").filter({ hasText: "토요 파이썬" }).click();
  const detail = page.getByRole("complementary", { name: "학기 수업 패널" });
  await detail.getByRole("button", { name: "수업 이름·단계 변경" }).click();
  const rename = page.getByRole("dialog", { name: "수업 이름·단계 변경" });
  await rename.getByRole("textbox").fill("토요 프로젝트");
  await rename.getByRole("button", { name: "저장" }).click();
  await expect(detail.getByText("토요 프로젝트", { exact: true })).toBeVisible();
});

test("월간 달력에서 이름을 저장하면 열린 상세와 달력에 함께 반영한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "월간 달력", exact: true }).click();
  const calendar = page.getByRole("article", { name: "월간 시간표" });
  await calendar.getByRole("button", { name: "10:00 토요 파이썬 정규 수업 예정" }).click();
  const detail = page.getByRole("dialog", { name: "수업 회차 상세" });
  await detail.getByRole("button", { name: "수업 이름·단계 변경" }).click();
  const rename = page.getByRole("dialog", { name: "수업 이름·단계 변경" });
  await rename.getByRole("textbox").fill("토요 프로젝트");
  await rename.getByRole("button", { name: "저장" }).click();
  await expect(detail.getByText("토요 프로젝트", { exact: true })).toBeVisible();
  await detail.getByRole("button", { name: "닫기", exact: true }).last().click();
  await expect(calendar.getByRole("button", { name: "10:00 토요 프로젝트 정규 수업 예정" })).toBeVisible();
});

for (const width of [1280, 390]) {
  test(`${width}px에서 수업 단계만 저장하고 과정 기본값으로 되돌린다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : 844 });
    await page.unroute("**/api/v1/**");
    const mock = await installAuthMock(page);
    await page.route("**/api/v1/curriculum/course-map", route => route.fulfill({ json: [
      { nodeId: "pas1", title: "Python AI Studio 1", courseIds: [71] },
      { nodeId: "pas2", title: "Python AI Studio 2", courseIds: [] },
    ] }));
    await page.goto("/schedule");
    await loginAs(page, "관리자");
    await page.getByRole("button", { name: "토요일", exact: true }).click();
    await page.getByRole("group", { name: "토요 파이썬 수업" }).getByRole("button").filter({ hasText: "토요 파이썬" }).click();
    for (const next of ["pas2", ""]) {
      await page.getByRole("button", { name: "수업 이름·단계 변경" }).click();
      const dialog = page.getByRole("dialog", { name: "수업 이름·단계 변경" });
      const stage = dialog.getByLabel("커리큘럼 단계");
      await expect(stage).toHaveValue(next ? "" : "pas2");
      await stage.selectOption(next);
      expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await dialog.getByRole("button", { name: "저장" }).click();
      await expect(dialog).toBeHidden();
      expect(mock.getScheduleMutations().at(-1)?.body).toMatchObject({ name: "토요 파이썬", curriculumNodeId: next });
    }
  });
}
