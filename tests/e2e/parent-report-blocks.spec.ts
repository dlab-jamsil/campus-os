import { expect, test, type Page } from "@playwright/test";
import { beginningBlockReport, blockReport, middleBlockReport } from "./support/parent-block-report-fixture";
import { enterParent, installParentMock, parentReport } from "./support/parent-fixture";

const viewports = [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }];
const shotDir = process.env.PARENT_REPORT_SHOTS;
// Full-page captures repeat the fixed tab bar over content; release it only while capturing.
async function capture(page: Page, path: string) {
  const nav = page.getByRole("navigation", { name: "학부모 메뉴" });
  await nav.evaluate(node => { node.dataset.captureStyle = node.getAttribute("style") ?? ""; node.style.position = "static"; });
  await page.screenshot({ path, fullPage: true });
  await nav.evaluate(node => { node.setAttribute("style", node.dataset.captureStyle ?? ""); delete node.dataset.captureStyle; });
}

async function routeBlockReports(page: Page) {
  await installParentMock(page, { latestReport: blockReport });
  await page.route("**/api/v1/parent/reports?*", route => route.fulfill({ json: { items: [middleBlockReport, beginningBlockReport, blockReport, parentReport], total: 4, page: 0, size: 20 } }));
}

/** Metric cards grouped by row: every row shares card top, label top and value top. */
async function expectMetricRows(page: Page, rowSizes: number[]) {
  const boxes = await page.locator('[data-block-type="METRICS"] dl > div').evaluateAll(nodes => nodes.map(node => {
    const [dt, dd] = [node.querySelector("dt")!, node.querySelector("dd")!].map(el => el.getBoundingClientRect());
    const card = node.getBoundingClientRect();
    return { top: Math.round(card.top), height: Math.round(card.height), dt: Math.round(dt.top), dd: Math.round(dd.top), dtHeight: Math.round(dt.height) };
  }));
  const rows = [...new Set(boxes.map(box => box.top))].map(top => boxes.filter(box => box.top === top));
  expect(rows.map(row => row.length)).toEqual(rowSizes);
  for (const row of rows) for (const key of ["height", "dt", "dd"] as const) expect(new Set(row.map(box => box[key])).size).toBe(1);
  return boxes;
}

for (const viewport of viewports) {
  test(`${viewport.width}px 블록형 리포트를 양식 순서대로 읽고 모르는 블록은 건너뛴다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await routeBlockReports(page);
    await enterParent(page, "/parent/home");
    const home = page.locator("section").filter({ hasText: "이 리포트 읽기" });
    await expect(home).toContainText("목표 3개 중 2개에 도달했어요.");
    await expect(home).toContainText("한 학기 동안 꾸준히 성장했어요.");
    if (shotDir) await capture(page, `${shotDir}/219-home-${viewport.width}.png`);

    await page.getByRole("link", { name: "이 리포트 읽기" }).click();
    const report = page.locator("article");
    await expect(report.getByRole("heading", { name: "마무리 리포트" })).toBeVisible();
    await expect(report.locator("[data-block-type]")).toHaveCount(7);
    expect(await report.locator("[data-block-type]").evaluateAll(nodes => nodes.map(node => node.getAttribute("data-block-type")))).toEqual(["ATTENDANCE", "METRICS", "GOAL_SCORES", "STRENGTHS", "IMPROVEMENTS", "ACHIEVEMENTS", "TEXT"]);
    for (const name of ["이번 학기 출결", "학습 지표", "학기 목표 도달", "잘한 점", "다음 학기에 함께 채울 점", "이번 학기 성과", "선생님 한마디"]) await expect(report.getByRole("heading", { name, exact: true, level: 4 })).toBeVisible();
    await expect(page.getByText("앞으로 추가될 유형")).toHaveCount(0);

    const goals = report.locator('[data-block-type="GOAL_SCORES"]');
    await expect(goals).toContainText("목표 도달률67%");
    await expect(goals).toContainText("목표 3개 중 2개에 도달했어요.");
    await expect(goals.locator('[data-tone="passed"]')).toHaveCount(2);
    await expect(goals.locator('li[data-tone="progress"]')).toContainText("연습 중");
    await expect(goals.locator('li[data-tone="progress"]')).toContainText("도움 받아 해결 · 4단계 중 2단계");
    for (const item of await goals.locator("li").all()) {
      const [title, badge] = [await item.locator("strong").boundingBox(), await item.locator(".status-badge").boundingBox()];
      const box = (await item.boundingBox())!;
      expect(Math.abs(title!.y - badge!.y)).toBeLessThanOrEqual(4);
      expect(badge!.x + badge!.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
    }
    await expect(report.locator('[data-block-type="METRICS"]')).toContainText("출석률(지각 포함)92%");
    await expect(report.locator('[data-block-type="METRICS"]')).toContainText("수업 진도85%");
    await expect(report.locator('[data-block-type="METRICS"]')).toContainText("작품 수3개");
    await expectMetricRows(page, viewport.width < 600 ? [2, 1] : [3]);
    const attendance = report.locator('[data-block-type="ATTENDANCE"] dl');
    await expect(attendance).toContainText("보강 완료1회");
    await expect(attendance.getByText("보강 예정", { exact: true })).toHaveCount(0);
    await expect(attendance.getByText("미확인", { exact: true })).toHaveCount(0);
    await expect(report.locator(".status-badge")).toHaveCount(3);
    await expect(report.locator('[data-block-type="STRENGTHS"]')).toContainText("관련 목표 · 반복문으로 같은 동작을 줄일 수 있다");
    await expect(report.locator('[data-block-type="IMPROVEMENTS"]')).toContainText("이렇게 도와줄게요");
    const achievements = report.locator('[data-block-type="ACHIEVEMENTS"]');
    await expect(achievements.getByRole("heading", { name: "날씨 알림 프로그램", level: 6 })).toBeVisible();
    await expect(achievements.getByRole("heading", { name: "작품", level: 5 })).toBeVisible();
    await expect(achievements).toContainText("코딩 기초 인증");
    await expect(achievements).toContainText("장려상");
    await expect(achievements).toContainText("발표회 참여");
    await expect(report.getByRole("heading", { name: "함께 보는 작품" })).toHaveCount(0);
    await expect(report.getByRole("heading", { name: "출결 요약" })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (shotDir) { await page.evaluate(() => window.scrollTo(0, 0)); await capture(page, `${shotDir}/219-report-${viewport.width}.png`); }

    await page.getByRole("button", { name: "리포트 선택", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("목표 3개 중 2개 도달");
    await expect(dialog).toContainText("목표 2개 중 1개 평가");
    if (shotDir) await page.screenshot({ path: `${shotDir}/219-list-${viewport.width}.png` });
    await dialog.getByRole("button", { name: /초기/ }).click();
    await expect(report.getByRole("heading", { name: "이번 학기 목표" })).toBeVisible();
    await expect(report.locator('[data-block-type="GOAL_LIST"] li')).toHaveCount(2);
    await expect(report).toContainText("처음 배우는 내용도 질문을 잘해서 기대돼요.");
    await expect(report.locator('[data-block-type="CLASS_INTRO"] h4 + span')).toHaveCount(0);

    await page.getByRole("button", { name: "리포트 선택", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: /중간/ }).filter({ hasText: "목표 2개 중 1개 평가" }).click();
    await expect(report.locator('[data-block-type="GOAL_SCORES"]')).toContainText("목표 2개 중 1개를 평가했어요. 나머지 1개는 평가 전이에요.");
    await expect(report.locator('li[data-tone="pending"]')).toContainText("평가 전");
    await expect(report.locator('li[data-tone="pending"] [aria-hidden="true"]')).toHaveCount(0);
    await expect(report.getByText("평균 도달률")).toHaveCount(0);
  });
}

test("PERCENT 목표를 모두 평가하면 홈과 리포트에 평균 도달률과 평가 수를 보여 준다", async ({ page }) => {
  const attainment = { scale: "PERCENT", passLevel: null, passedGoals: null, scoredGoals: 2, totalGoals: 2, rate: 0.815 };
  const scores = { key: "goalScores", type: "GOAL_SCORES", label: "목표 평가", value: { attainment, items: [
    { goalKey: "loop", title: "반복문으로 같은 동작을 줄일 수 있다", levels: 4, value: 80, levelLabel: null, comment: "", rate: 0.8, passed: null },
    { goalKey: "if", title: "조건에 따라 다른 결과를 만들 수 있다", levels: 4, value: 83, levelLabel: null, comment: "", rate: 0.83, passed: null },
  ] } };
  const percentReport = { ...middleBlockReport, id: 42, attainment, blocks: [scores] };
  await installParentMock(page, { latestReport: percentReport });
  await page.route("**/api/v1/parent/reports?*", route => route.fulfill({ json: { items: [percentReport], total: 1, page: 0, size: 20 } }));
  await enterParent(page, "/parent/home");
  const home = page.locator("section").filter({ hasText: "이 리포트 읽기" });
  await expect(home).toContainText("목표 2개를 모두 평가했고 평균 도달률은 82%예요.");
  await page.getByRole("link", { name: "이 리포트 읽기" }).click();
  const block = page.locator('[data-block-type="GOAL_SCORES"]');
  await expect(block).toContainText("평균 도달률82%");
  await expect(block).toContainText("목표 2개를 모두 평가했어요.");
  await expect(block.getByText("82%")).toHaveCount(1);
  await expect(block.locator("li").first()).toContainText("80%");
});

for (const count of [4, 5]) test(`390px 학습 지표 ${count}개는 2열로 놓이고 같은 행의 값이 같은 높이에 있다`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const metrics = ["ATTENDANCE", "LESSON_PROGRESS", "LESSON_ACCURACY", "ASSESSMENT_SCORE", "WORK_COUNT"].slice(0, count).map((metric, i) => ({ metric, value: 80 + i }));
  const report = { ...blockReport, id: 50 + count, blocks: [{ key: "metrics", type: "METRICS", label: "학습 지표", value: { items: metrics } }] };
  await installParentMock(page, { latestReport: report });
  await page.route("**/api/v1/parent/reports?*", route => route.fulfill({ json: { items: [report], total: 1, page: 0, size: 20 } }));
  await enterParent(page, "/parent/reports");
  await expect(page.locator('[data-block-type="METRICS"]')).toContainText("문제 정답률");
  const boxes = await expectMetricRows(page, count === 4 ? [2, 2] : [2, 2, 1]);
  // Labels break only between words: "문제 정답률" stays on one line in a 2-column card.
  expect(boxes[2].dtHeight).toBeLessThan(30);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("블록이 모두 모르는 유형이면 공유 본문으로 보여 준다", async ({ page }) => {
  await installParentMock(page);
  const unknownOnly = { ...blockReport, id: 41, blocks: [{ key: "future", type: "PORTFOLIO_TIMELINE", label: "새 유형", value: {} }] };
  await page.route("**/api/v1/parent/reports?*", route => route.fulfill({ json: { items: [unknownOnly], total: 1, page: 0, size: 20 } }));
  await enterParent(page, "/parent/reports");
  await page.getByRole("button", { name: "리포트 선택", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /마무리/ }).click();
  await expect(page.getByRole("heading", { name: "선생님 피드백" })).toBeVisible();
  await expect(page.getByText("조건문과 반복문을 연결해 작은 프로그램을 완성했습니다.")).toBeVisible();
  await expect(page.getByText("새 유형")).toHaveCount(0);
});
