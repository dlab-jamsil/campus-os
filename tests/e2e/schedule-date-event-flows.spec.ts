import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

for (const width of [1280, 390]) test(`${width}px에서 빈 날짜에 대회·시험을 등록하고 학기 휴강을 해제한다`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: width === 1280 ? 720 : 844 });
  await page.clock.setFixedTime(new Date("2026-08-23T03:00:00Z"));
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "월간 달력", exact: true }).click();
  const date = "2026-08-23";
  const add = page.getByRole("button", { name: date + " 일정 등록" });
  const form = page.getByRole("dialog");
  for (const [kind, name] of [["대회", "창작 대회"], ["자격증 시험", "COS 2급"]]) {
    await add.click();
    await expect(form.getByLabel("날짜", { exact: true })).toHaveValue(date);
    await form.getByRole("radio", { name: kind, exact: true }).check();
    await form.getByLabel("일정 이름").fill(name);
    if (kind === "자격증 시험") {
      await page.screenshot({path: info.outputPath("date-event-" + width + ".png")});
      const box = (await form.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    await form.getByRole("button", { name: "일정 저장" }).click();
    await expect(page.getByRole("button", { name: date + " " + name + " 일정" })).toBeVisible();
  }
  await page.reload();
  await page.getByRole("tab", { name: "오늘 수업", exact: true }).click();
  await expect(page.getByRole("list", {name: "날짜별 일정"})).toContainText("COS 2급");
  if (width === 390) await page.getByRole("button", { name: "시간표 더보기" }).click();
  await page.getByRole("button", { name: "일정 등록", exact: true }).click();
  await form.getByRole("radio", { name: "휴강", exact: true }).check();
  await expect(form).toContainText("같은 요일의 다음 수업일");
  await form.getByRole("button", { name: "학기 휴강 저장" }).click();
  const list = page.getByRole("list", {name: "날짜별 일정"});
  await expect(list).toContainText("학기 전체 휴강");
  await list.getByRole("button", {name: "학기 전체 휴강 일정 수정"}).click();
  await form.getByRole("button", {name: "일정 삭제"}).click();
  await form.getByRole("button", {name: "삭제 확인"}).click();
  await expect(list).not.toContainText("학기 전체 휴강");
  await expect(list).toContainText("창작 대회");
  expect(mock.getScheduleMutations().at(-1)?.body).toMatchObject({ excludedDates: [], calendarEvents: expect.arrayContaining([
    { date, kind: "CONTEST", title: "창작 대회" }, { date, kind: "CERTIFICATION", title: "COS 2급" },
  ]) });
});

test("강사는 달력의 일정 등록 도구를 볼 수 없다", async ({page}) => {
  await page.goto("/schedule");
  await loginAs(page, "Young 강사");
  await page.getByRole("tab", {name: "월간 달력"}).click();
  await expect(page.getByRole("article", {name: "월간 시간표"})).toBeVisible();
  await expect(page.getByRole("button", {name: /일정 등록/})).toHaveCount(0);
});

test("날짜 일정을 지원하지 않는 서버에서는 등록 도구를 숨긴다", async ({ page }) => {
  await page.route("**/api/v1/academic/semesters", (route) => route.fulfill({ json: [
    { id: 101, name: "가을학기", startDate: "2026-08-24", weekCount: 12, excludedDates: [], memo: null, version: 0 },
  ] }));
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "월간 달력", exact: true }).click();
  await expect(page.getByRole("article", { name: "월간 시간표" })).toBeVisible();
  await expect(page.getByRole("button", { name: /일정 등록/ })).toHaveCount(0);
});
