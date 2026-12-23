import { expect, expectDialogFitsViewport, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
  test(`${width}px 시간표의 첫 수업과 학기·보기 설정`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    const items = ["MONDAY", "SATURDAY", "MONDAY", "SATURDAY"].map((dayOfWeek, index) => ({
      sessionId: 100 + index, classId: 200 + index, className: "파이썬 기초", courseId: 71, courseName: "Python C1",
      instructorId: index < 2 ? 2 : 7, instructorName: index < 2 ? "Young" : "James", date: index % 2 ? "2026-08-29" : "2026-08-24",
      startsAt: "15:00:00", endsAt: "17:00:00", room: "LAB 1", sessionType: "REGULAR", status: "SCHEDULED",
      classSlot: { dayOfWeek, startsAt: "15:00:00", endsAt: "17:00:00", room: "LAB 1", version: 0 }, version: 0, roster: [],
    }));
    await page.route("**/api/v1/academic/schedule?**", route => route.fulfill({
      json: { items, page: 0, size: 100, totalElements: items.length, totalPages: 1 },
    }));
    await page.goto("/schedule");
    await loginAs(page, "관리자");
    const settings = page.getByRole("button", { name: "학기·보기 설정" });
    for (const day of ["평일", "토요일"]) {
      await page.getByRole("button", { name: day, exact: true }).click();
      const card = page.getByRole("region", { name: day + " 강사별 시간표" }).getByRole("group").first();
      await expect(card).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: info.outputPath(`177-${width}-${day}.png`) });
      if (width === 390) {
        expect((await card.boundingBox())!.y).toBeLessThanOrEqual(320);
        const filter = (await page.getByLabel("강사 선택", { exact: true }).boundingBox())!;
        const toggle = (await page.getByRole("button", { name: day, exact: true }).boundingBox())!;
        expect(filter.y + filter.height / 2).toBeCloseTo(toggle.y + toggle.height / 2, 0);
        expect(filter.height).toBeGreaterThanOrEqual(44);
      }
    }
    if (width > 390) {
      await expect(settings).toBeHidden();
      await expect(page.getByLabel("조회할 시간표 선택")).toBeVisible();
      return;
    }
    const row = (await settings.boundingBox())!;
    for (const name of ["수업 추가", "시간표 더보기"]) {
      const box = (await page.getByRole("button", { name, exact: true }).boundingBox())!;
      expect(box.y).toBe(row.y);
      expect(box.height).toBe(44);
    }
    await settings.press("Enter");
    await expect(page.getByRole("dialog", { name: "학기·보기 설정" })).toBeVisible();
    await page.screenshot({ animations: "disabled", path: info.outputPath("177-390-settings.png") });
    await page.keyboard.press("Escape");
    await expect(settings).toBeFocused();
  });
}

test("390px 후속 대화상자와 학생 배정 종료 후 시트 버튼으로 초점이 돌아온다", async ({ page }, info) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { includeSecondScheduleSemester: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  const settings = page.getByRole("button", { name: "학기·보기 설정" });
  const more = page.getByRole("button", { name: "시간표 더보기" });
  await settings.click();
  await expectDialogFitsViewport(page, page.getByRole("dialog"));
  expect((await page.getByRole("button", { name: "전체 표 보기" }).boundingBox())!.height).toBe(44);
  await page.getByRole("button", { name: "학기 관리" }).click();
  await expect(page.getByRole("dialog", { name: "학기 관리" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();
  await more.click();
  await page.getByRole("button", { name: "일정 등록", exact: true }).click();
  await expect(page.getByRole("radio", { name: "휴강" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
  await more.press("Enter");
  await page.getByRole("button", { name: "학생 배정", exact: true }).click();
  const end = page.getByRole("button", { name: "학생 배정 종료" });
  await expect(end).toBeFocused();
  await end.press("Enter");
  await expect(more).toBeFocused();
  await settings.click();
  await page.getByLabel("조회할 시간표 선택").selectOption("102");
  await page.keyboard.press("Escape");
  await expect(settings).toContainText("2027 봄학기");
  await expect(settings).toContainText("다른 학기");
  await expect(page.getByRole("button", { name: "수업 추가" })).toBeEnabled();
  await page.screenshot({ path: info.outputPath("177-390-other.png") });
});

test("390px 강사는 시트를 닫아도 전체 시간표 조회 상태를 볼 수 있다", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/schedule");
  await loginAs(page, "Young 강사");
  const settings = page.getByRole("button", { name: "학기·보기 설정" });
  await settings.click();
  await page.getByRole("button", { name: "전체 시간표", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(settings).toContainText("전체 시간표");
  await expect(page.getByRole("button", { name: "토요일", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "수업 추가" })).toBeHidden();
  await page.screenshot({ path: info.outputPath("177-390-campus.png") });
});
