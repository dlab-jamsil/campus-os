import { expect, loginAs, test } from "./support/core-flow-fixture";
import { mockLearningSummary, scaleLearningFixture } from "./support/learning-summary-mock";

const submittedAt = "2026-12-12T01:11:00Z";
const result = { blockId: "loop", kind: "code", status: "INCORRECT", submittedAt };
const unit = {
  collectionIds: [601], lessonId: 21, chapterTitle: "반복문", unitId: 13, pageTitle: "1부터 10까지 출력하기",
  visitedAt: submittedAt, completedAt: null, activeSeconds: 600, todayActiveSeconds: 300,
  explanationCount: 2, lastExplanationAt: submittedAt,
  blocks: [{ ...result, attempts: 3, todayAttempts: 3, solvedToday: false }],
};
const data = {
  studentId: 7001, studentName: "학생002", today: "2026-12-12",
  collections: [{ collectionId: 601, title: "차근차근 배우는 파이썬" }],
  pages: [unit, { ...unit, unitId: 14, pageTitle: "구구단 출력하기", completedAt: submittedAt, todayActiveSeconds: 0,
    blocks: [{ ...unit.blocks[0], status: "CORRECT", attempts: 1, todayAttempts: 1, solvedToday: true }] }],
};

for (const width of [390, 768, 1280]) test(`${width}px 진도표에서 답안을 비교하고 선택한 학생으로 돌아간다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
  await mockLearningSummary(page, { ...scaleLearningFixture(10, 3, 2), collectionTitle: "파이썬 기초 학습 순서" });
  const requests: string[] = [];
  await page.route("**/v1/students/7001/learning**", route => {
    const url = route.request().url();
    requests.push(url);
    if (!url.includes("/attempts")) return route.fulfill({ json: data });
    const older = url.includes("beforeId=3");
    const items = (older ? [2, 1] : [4, 3]).map(id => ({
      ...result, id, answer: `for i in range(${id}):\n    print(i)`, feedback: null, blockId: id === 3 ? "other" : "loop",
    }));
    return route.fulfill({ json: { items, hasMore: !older } });
  });
  await page.goto("/lessons?collection=601&tab=learning");
  await loginAs(page, "관리자");
  const link = page.getByRole("link", { name: "학생002 학습 현황 자세히 보기" });
  await link.click();
  const open = page.getByRole("button", { name: "최근 답안 보기" });
  await expect(open).toBeVisible();
  await expect(page.getByText("5분", { exact: true })).toBeVisible();
  expect(requests.every(url => url.endsWith("learning?collectionId=601"))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.CAPTURE_STUDENT_LEARNING) await page.screenshot({ path: `docs/reviews/323/learning-${width}.png` });
  await open.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("range(4)");
  await dialog.getByText("이전 제출 더 보기").click();
  await expect(dialog).toContainText("range(2)");
  await expect(dialog).not.toContainText("range(3)");
  await expect(dialog.locator("[data-changed=true]")).toHaveCount(2);
  if (process.env.CAPTURE_STUDENT_LEARNING) await page.screenshot({ path: `docs/reviews/323/answers-${width}.png` });
  await dialog.getByText("1회 전").click();
  await expect(dialog).toContainText("range(1)");
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await page.getByRole("button", { name: "전체 교안" }).click();
  await expect(open).toBeVisible();
  await expect.poll(() => requests.at(-1)).toMatch(/\/learning$/);
  await page.getByRole("link", { name: "진도표로" }).click();
  await expect(link).toBeFocused();
});

test("학생 상세에서 전체 교안의 미측정과 0초를 구분한다", async ({ page }) => {
  let seconds: number | null = null;
  await page.route("**/v1/students/4/learning**", route => route.fulfill({ json: { ...data, studentId: 4,
    pages: [{ ...unit, blocks: [], visitedAt: null, activeSeconds: seconds, todayActiveSeconds: seconds, explanationCount: 0, lastExplanationAt: null }] } }));
  await page.goto("/students?student=4&tab=learning");
  await loginAs(page, "관리자");
  await page.getByRole("link", { name: "학습 현황 자세히 보기" }).click();
  await expect(page.getByText("아직 학습 기록이 없습니다.")).toBeVisible();
  await expect(page.getByText("미측정", { exact: true })).toBeVisible();
  seconds = 0;
  await page.getByRole("button", { name: "차근차근 배우는 파이썬" }).click();
  await expect(page.getByText("0초", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "학생 상세로" }).click();
  await expect(page.getByRole("link", { name: "학습 현황 자세히 보기" })).toBeVisible();
});

test("권한 오류 뒤에 다시 불러올 수 있다", async ({ page }) => {
  let status = 403;
  await page.route("**/v1/students/7001/learning**", route => route.fulfill({ status, json: status === 200 ? data : {} }));
  await page.goto("/students/7001/learning");
  await loginAs(page, "관리자");
  await expect(page.getByRole("alert")).toContainText("이 기록을 볼 수 없습니다");
  status = 200;
  await page.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(page.getByText("최근 답안 보기")).toBeVisible();
});

test("최근 제출이 모두 다른 문제여도 이전 기록에서 선택한 답안을 찾는다", async ({ page }) => {
  await page.route("**/v1/students/7001/learning**", route => {
    const url = route.request().url();
    if (!url.includes("/attempts")) return route.fulfill({ json: data });
    const older = url.includes("beforeId=2");
    return route.fulfill({ json: { hasMore: !older, items: [{
      ...result, id: older ? 1 : 2, kind: older ? "code" : "essay", answer: older ? "print(1)" : "다른 답안", feedback: null,
    }] } });
  });
  await page.goto("/students/7001/learning");
  await loginAs(page, "관리자");
  await page.getByText("최근 답안 보기").click();
  await expect(page.getByText("다른 답안")).toHaveCount(0);
  await page.getByRole("button", { name: "이전 제출 더 보기" }).click();
  await expect(page.getByText("print(1)")).toBeVisible();
});
