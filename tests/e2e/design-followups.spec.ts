import { expect, loginAs, test } from "./support/core-flow-fixture";
import { pageTool } from "./support/lesson-authoring";

test("홈 시계가 연락 경계와 수업 시작·종료를 갱신하고 분마다 API를 호출하지 않는다", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-08-25T09:29:00+09:00") });
  const requests: string[] = [];
  page.on("request", request => { if (/\/api\/v1\/(dashboard|attendance\/today)(\?|$)/.test(request.url())) requests.push(request.url()); });
  await page.goto("/dashboard"); await loginAs(page, "관리자");
  const arrival = page.getByRole("region", { name: "지금과 다음 수업" });
  const contacts = page.getByRole("region", { name: "연락할 학생" });
  await expect(arrival).toContainText("31분 후 시작");
  await expect(contacts).toContainText("지금 연락할 학생이 없습니다");
  const initialRequests = requests.length;
  await page.clock.runFor(60_000);
  await expect(arrival).toContainText("30분 후 시작");
  await expect(contacts.getByRole("listitem")).toHaveCount(1);
  await page.clock.fastForward(30 * 60_000);
  await expect(arrival).toContainText("10:00–12:00 수업 중");
  await expect(page.getByRole("list", { name: "오늘 시간표" })).toContainText("진행 중");
  await page.clock.fastForward(120 * 60_000);
  await expect(arrival).toContainText("다음 수업 13:00");
  await expect(page.getByRole("button", { name: "종료된 시간대 1개 · 수업 1개 보기" })).toBeVisible();
  expect(requests).toHaveLength(initialRequests);
  await page.getByRole("link", { name: "출결", exact: true }).click();
  const afterLeaving = requests.length;
  await page.clock.fastForward(60_000);
  expect(requests).toHaveLength(afterLeaving);
});

test("과거 출결 날짜를 보존하고 홈 연락 명단은 오늘로 조회하며 직접 URL 날짜를 우선한다", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-08-25T11:00:00+09:00"));
  await page.goto("/attendance"); await loginAs(page, "관리자");
  await page.getByLabel("출결 날짜").fill("2026-08-15");
  await expect(page.getByText("날짜 B 학생", { exact: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "대시보드", exact: true }).click();
  await expect(page.getByRole("region", { name: "연락할 학생" })).toContainText("샘플학생01");
  await expect(page.getByRole("region", { name: "연락할 학생" })).not.toContainText("날짜 B 학생");
  await page.getByRole("link", { name: "출결", exact: true }).click();
  await expect(page.getByLabel("출결 날짜")).toHaveValue("2026-08-15");
  await page.goto("/attendance?date=2026-08-22");
  await expect(page.getByLabel("출결 날짜")).toHaveValue("2026-08-22");
});

test("캠퍼스 자정에는 홈 데이터를 새 날짜로 조회한다", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-08-25T23:59:00+09:00") });
  let day = "2026-08-25";
  await page.route("**/api/v1/dashboard", route => route.fulfill({ json: {
    role: "ADMIN", date: day, classCount: 0, classes: [], rosterCount: 0,
    checkedAttendanceCount: 0, lateCount: 0, absentCount: 0, notArrivedCount: 0,
    pendingMakeupCount: 0, unconfirmedOperationCount: 0,
  } }));
  const dates: string[] = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.pathname.endsWith("/attendance/today")) dates.push(url.searchParams.get("date")!);
  });
  await page.goto("/dashboard"); await loginAs(page, "관리자");
  await expect(page.getByRole("region", { name: `${day} 운영 현황` })).toBeVisible();
  day = "2026-08-26";
  await page.clock.fastForward(60_000);
  await expect(page.getByRole("region", { name: `${day} 운영 현황` })).toBeVisible();
  await expect.poll(() => dates.at(-1)).toBe(day);
});

for (const width of [1280, 768, 390]) {
  test(`${width}px 자동 저장 중 자료 추가 안내와 입력 보존`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    let saving = false;
    await page.route("**/api/v1/lessons/201/units/*", async route => {
      if (route.request().method() === "PUT" && !saving) { saving = true; await waiting; }
      await route.fallback();
    });
    await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
    await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
    await page.getByLabel("페이지 제목", { exact: true }).fill("자동 저장 중 첨부");
    await pageTool(page, "첨부 자료");
    await page.getByRole("button", { name: "자료 추가", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "자료 추가" });
    await dialog.getByLabel("자료명", { exact: true }).fill("추가할 링크");
    await dialog.getByLabel("웹 주소", { exact: true }).fill("https://example.com/lesson");
    await expect.poll(() => saving).toBe(true);
    await expect(dialog.getByRole("status")).toContainText("저장이 끝나면 추가 버튼을 눌러 주세요");
    await expect(dialog.getByRole("button", { name: "저장 중", exact: true })).toBeDisabled();
    if (process.env.CAPTURE_REVIEW) await page.screenshot({ path: `docs/reviews/design-followups/resource-${width}.png`, fullPage: true });
    release();
    await expect(dialog.getByRole("button", { name: "추가", exact: true })).toBeEnabled();
    await expect(dialog.getByLabel("자료명", { exact: true })).toHaveValue("추가할 링크");
    await expect(dialog.getByLabel("웹 주소", { exact: true })).toHaveValue("https://example.com/lesson");
    await dialog.getByRole("button", { name: "추가", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("첨부 자료를 추가했습니다", { exact: true })).toBeVisible();
  });

  test(`${width}px 선택 행은 공용 배경만 사용하고 인접 요소가 넘치지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    await page.clock.setFixedTime(new Date("2026-08-25T11:00:00+09:00"));
    await page.goto("/dashboard"); await loginAs(page, "관리자");
    await expect(page.getByRole("region", { name: "연락할 학생" })).toContainText("샘플학생01");
    if (process.env.CAPTURE_REVIEW) await page.screenshot({ path: `docs/reviews/design-followups/dashboard-${width}.png`, fullPage: true });
    // 교안 목록은 #577에서 과정 칸 대신 선택기를 쓰므로, 교안 영역은 강의 목차의 현재 페이지 행으로 확인합니다.
    for (const path of ["/counseling", "/contests", "/curriculum", "/instructors?instructor=2", "/lessons?collection=601&chapter=201"]) {
      await page.goto(path === "/curriculum" ? "/curriculum?view=catalog" : path);
      if (path === "/curriculum") await page.getByRole("tab", { name: "로드맵 편집" }).click();
      if (path.startsWith("/lessons")) {
        const toggle = page.getByRole("button", { name: "목차 열기", exact: true });
        await expect(page.getByRole("button", { name: /^목차 (열기|닫기)$/ })).toBeVisible();
        if (await toggle.isVisible()) await toggle.click();
      }
      if (path === "/counseling" && width > 900) await page.locator(".selected-row").first().click();
      const current = page.locator('.selected-row[aria-current]:not([aria-current="false"])').first();
      await expect(current).toBeVisible();
      await expect(current).toHaveCSS("background-color", "rgb(255, 244, 239)");
      await expect(current).toHaveCSS("box-shadow", "none");
      const geometry = await current.evaluate(element => {
        const style = getComputedStyle(element);
        const bounds = element.getBoundingClientRect();
        return { left: style.borderLeftWidth, right: style.borderRightWidth, fits: element.scrollWidth <= element.clientWidth, x: bounds.x, end: bounds.right, viewport: innerWidth };
      });
      expect(geometry.left).toBe(geometry.right);
      expect(geometry.fits).toBe(true);
      expect(geometry.x).toBeGreaterThanOrEqual(0);
      expect(geometry.end).toBeLessThanOrEqual(geometry.viewport);
      if (process.env.CAPTURE_REVIEW) await page.screenshot({ path: `docs/reviews/design-followups/${path.split("?")[0].slice(1)}-${width}.png`, fullPage: true });
    }
  });
}

test.describe("터치 화면", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("공용 버튼은 터치 후 hover 색상이 고정되지 않는다", async ({ page }) => {
    await page.goto("/lessons"); await loginAs(page, "관리자");
    await page.getByRole("button", { name: "교안 만들기", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "교안 만들기" });
    const primary = dialog.locator(".primary-button");
    const ghost = dialog.locator(".ghost-button");
    await primary.hover({ force: true });
    await expect(primary).toHaveCSS("background-color", "rgb(20, 24, 31)");
    await ghost.hover();
    await expect(ghost).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  });
});

for (const hasTouch of [false, true]) {
  test.describe(hasTouch ? "터치 공통 계약" : "데스크톱 공통 계약", () => {
    test.use({ hasTouch, viewport: hasTouch ? { width: 390, height: 844 } : { width: 1280, height: 720 } });
    test("홈 보조 링크·작성 종류와 상담 필터가 공통 규격을 따른다", async ({ page }) => {
      await page.goto("/dashboard"); await loginAs(page, "관리자");
      const link = page.getByRole("link", { name: /시간표 보기|전체 시간표/ });
      await expect(link).toHaveCSS("color", "rgb(20, 24, 31)");
      await expect(link).toHaveCSS("text-decoration-line", "underline");
      const categories = page.locator('[aria-label="공유 내용 카테고리"]');
      await expect(categories).toHaveCount(0);
      await page.getByLabel("공유할 내용").focus();
      await expect(categories).toHaveCSS("border-radius", "6px");
      await expect(categories.locator('[aria-pressed="true"]')).toHaveCSS("background-color", "rgb(255, 244, 239)");
      for (const button of await categories.getByRole("button").all()) await expect(button).toHaveCSS("border-radius", "6px");
      await page.goto("/counseling");
      const filters = page.getByRole("tablist", { name: "상담 상태" }).getByRole("tab");
      await expect(filters.first()).toBeVisible();
      for (const button of await filters.all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(hasTouch ? 44 : 40);
    });
  });
}
