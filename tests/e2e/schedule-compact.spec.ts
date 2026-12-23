import { expect, loginAs, test } from "./support/core-flow-fixture";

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
