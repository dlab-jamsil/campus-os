import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

const semester = { id: 101, name: "2026 가을학기", startDate: "2026-08-01", weekCount: 11, excludedDates: ["2026-08-27"], calendarEvents: [], memo: null, version: 0 };

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-25T11:00:00+09:00"));
});

for (const account of ["관리자", "권한 있는 직원", "권한 없는 직원"]) {
  test(`${account} 홈의 출결 안내·버튼과 직접 URL 권한이 일치한다`, async ({ page }) => {
    const canManage = account !== "권한 없는 직원";
    await page.unroute("**/api/v1/**");
    await installAuthMock(page, { capabilities: canManage ? ["ATTENDANCE_MANAGE"] : [] });
    const requests: string[] = [];
    page.on("request", request => { if (request.url().includes("/api/v1/attendance/")) requests.push(request.url()); });
    await page.goto("/dashboard");
    if (account === "관리자") await loginAs(page, account); else await loginWithCredentials(page, "staff");
    const contacts = page.getByRole("region", { name: "연락할 학생" });
    const changes = page.getByRole("region", { name: "일정 변경" });
    const summary = page.getByRole("region", { name: "2026-08-25 운영 현황" });
    await expect(summary).toContainText("미도착 · 지각1명");
    await expect(summary).toContainText("진행 중 보강2건");
    if (canManage) {
      await expect(contacts.getByRole("listitem")).toHaveCount(1);
      await expect(changes.getByRole("listitem")).toHaveCount(1);
      await expect(summary.getByRole("button")).toHaveCount(3);
      await expect(page.getByRole("button", { name: "출결 열기", exact: true })).toBeVisible();
      await contacts.getByRole("button", { name: "출결에서 처리" }).click();
      await expect(page).toHaveURL(/\/attendance\?date=2026-08-25&status=/);
      await page.goto("/dashboard");
      await page.getByRole("button", { name: "보강 관리", exact: true }).click();
      await expect(page).toHaveURL(/\/attendance\?view=makeup$/);
    } else {
      await expect(contacts).toContainText("출결 관리 권한이 없어 연락할 학생을 조회할 수 없습니다.");
      await expect(changes).toContainText("출결 관리 권한이 없어 보강 일정을 조회할 수 없습니다.");
      await expect(contacts).not.toContainText("연락할 학생이 없습니다");
      await expect(changes).not.toContainText("예정된 보강이 없습니다");
      await expect(contacts.getByRole("button")).toHaveCount(1);
      await expect(contacts.getByRole("button")).toHaveAccessibleName(/^문자 발송/);
      await expect(changes.getByRole("button")).toHaveCount(0);
      await expect(summary.getByRole("button")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "출결 열기", exact: true })).toHaveCount(0);
      await page.goto("/attendance?view=makeup");
      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(page.getByRole("region", { name: "연락할 학생" })).toContainText("조회할 수 없습니다");
      expect(requests).toEqual([]);
    }
  });
}

test("목요일 휴강일은 화요일 수업과 개강 주차를 휴강으로 바꾸거나 뒤로 밀지 않는다", async ({ page }) => {
  await page.route("**/api/v1/academic/semesters", route => route.fulfill({ json: [semester] }));
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const line = page.getByRole("region", { name: "2026 가을학기 학기 노선" });
  await expect(line).toContainText("개강 후 4주차");
  await expect(line).toContainText("이번 주 휴강일 8/27");
  await expect(line).not.toContainText("휴강 주간");
  await expect(line.getByRole("listitem")).toHaveCount(11);
  await expect(line.locator("li[aria-current=step]")).toHaveText("4주8/22");
  await expect(line.getByRole("listitem").last()).toHaveText("11주10/10");
  await expect(page.getByRole("region", { name: "지금과 다음 수업" })).toContainText("10:00–12:00 수업 중");
  await expect(page.getByRole("list", { name: "오늘 시간표" })).toContainText("진행 중");
});

test("기준 11주가 지난 뒤에도 반별 수업일 확인 없이 종강으로 단정하지 않는다", async ({ page }) => {
  await page.route("**/api/v1/academic/semesters", route => route.fulfill({ json: [{ ...semester, startDate: "2026-06-01" }] }));
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const line = page.getByRole("region", { name: "2026 가을학기 학기 노선" });
  await expect(line).toContainText("개강 후 13주차");
  await expect(line).toContainText("수업별 종강일은 시간표에서 확인하세요.");
  await expect(line.getByText("종강", { exact: true })).toHaveCount(0);
});

for (const width of [390, 768, 1280]) {
  for (const textSize of [100, 200]) {
    test(`${width}px 글자 ${textSize}%에서 학기 날짜와 역 이름이 겹치지 않는다`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
      await page.goto("/dashboard");
      await loginAs(page, "관리자");
      await page.evaluate(size => { document.documentElement.style.fontSize = `${size}%`; }, textSize);
      const track = page.getByRole("region", { name: "개강일 기준 주차별 시작일", exact: true });
      await expect(track.getByRole("listitem")).toHaveCount(11);
      const current = track.locator('li[aria-current="step"]');
      await expect.poll(async () => {
        const parent = (await track.boundingBox())!;
        const station = (await current.boundingBox())!;
        return station.x >= parent.x && station.x + station.width <= parent.x + parent.width;
      }).toBe(true);
      const stations = await track.locator("li").evaluateAll(items => items.map(item => {
        const cell = item.getBoundingClientRect();
        const label = item.querySelector("b")!.getBoundingClientRect();
        const date = item.querySelector("time")!.getBoundingClientRect();
        return { left: Math.min(label.left, date.left), right: Math.max(label.right, date.right), cellLeft: cell.left, cellRight: cell.right, labelBottom: label.bottom, dateTop: date.top };
      }));
      for (const [index, station] of stations.entries()) {
        expect(station.left).toBeGreaterThanOrEqual(station.cellLeft);
        expect(station.right).toBeLessThanOrEqual(station.cellRight);
        expect(station.dateTop).toBeGreaterThanOrEqual(station.labelBottom);
        if (index > 0) expect(stations[index - 1].right).toBeLessThan(station.left);
      }
      const metrics = await page.getByRole("region", { name: "2026-08-25 운영 현황" }).locator("button").evaluateAll(items => items.map(item => {
        const text = document.createRange();
        text.selectNodeContents(item.querySelector("span")!);
        return { cell: item.getBoundingClientRect().toJSON(), label: text.getBoundingClientRect().toJSON() };
      }));
      for (const metric of metrics) {
        expect(metric.label.left).toBeGreaterThanOrEqual(metric.cell.left);
        expect(metric.label.right).toBeLessThanOrEqual(metric.cell.right);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (await track.evaluate(element => element.scrollWidth > element.clientWidth)) {
        await page.keyboard.press("Tab");
        await track.focus();
        await expect(track).toBeFocused();
        const before = await track.evaluate(element => element.scrollLeft);
        await page.keyboard.press("ArrowRight");
        await expect.poll(() => track.evaluate(element => element.scrollLeft)).toBeGreaterThan(before);
      }
    });
  }
}

test("390px 첫 주에는 주차 목록 왼쪽을 흐리지 않는다", async ({ page }, testInfo) => {
  await page.route("**/api/v1/academic/semesters", route => route.fulfill({ json: [{ ...semester, startDate: "2026-08-22" }] }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const track = page.getByRole("region", { name: "개강일 기준 주차별 시작일" });
  await expect(track.locator('li:first-child[aria-current="step"]')).toBeVisible();
  await expect(track).toHaveCSS("mask-image", /^linear-gradient\(to right, rgb\(0, 0, 0\),/);
  await page.screenshot({ path: testInfo.outputPath("first-week.png") });
});
