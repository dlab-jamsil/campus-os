import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { mockLearningSummary } from "./support/learning-summary-mock";

// FE #579: 목차 행의 구성·학생 완료·검토 대기, 초안만 배지, 칩 필터와 학습 현황 탭의 검토 대기 수.
const pendingAnswer = { id: 9101, lessonId: 202, unitId: 402, blockId: "q1", kind: "essay" as const, answer: "답", status: "PENDING", feedback: "", version: 1, submittedAt: "2026-12-01T01:00:00Z", reviewedAt: null };

test("목차는 챕터별 구성·학생 완료·검토 대기를 보여 주고 초안과 검토 대기만 걸러 본다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { includeSecondLessonChapter: true });
  const requests = await mockLearningSummary(page, { chapters: [{ chapterId: 201, title: "객체지향", unitIds: [401] }, { chapterId: 202, title: "반복문 프로젝트", unitIds: [402, 403] }], students: [
    { studentId: 1, name: "김서연", classId: 46007, className: "토요 파이썬", completedUnitIds: [402], lastLearnedAt: "2026-12-01T01:00:00Z", risk: null, answers: [pendingAnswer] },
    { studentId: 2, name: "박도윤", classId: 46007, className: "토요 파이썬", completedUnitIds: [], lastLearnedAt: null, risk: "NOT_STARTED" },
  ] });
  await page.goto("/lessons?collection=601"); await loginAs(page, "관리자");
  await expect(page.getByTestId("collection-summary")).toHaveText(/^2챕터 · \d+쪽 · 연결 과정 없음$/);
  // 학생 목록은 필요 없으므로 가장 작은 페이지로 요약만 받습니다.
  await expect.poll(() => requests.summary.at(-1)?.get("size")).toBe("1");
  const tabs = page.getByRole("navigation", { name: "교안 화면", exact: true });
  await expect(tabs.getByRole("button", { name: "학습 현황, 검토 대기 1개" })).toContainText("검토 1");

  const outline = page.getByRole("region", { name: "챕터 목차" });
  const rows = outline.getByRole("listitem").filter({ has: page.getByRole("checkbox") });
  const draft = rows.filter({ hasText: "객체지향" }); const ready = rows.filter({ hasText: "반복문 프로젝트" });
  await expect(draft).toContainText("초안"); await expect(draft).toContainText("학생에게 안 보임");
  await expect(ready).not.toContainText("초안");
  await expect(ready).toContainText("25%");
  await expect(ready.getByLabel("검토 대기 1개")).toHaveText("1");
  await expect(ready.getByRole("button", { name: "반복문 프로젝트 페이지 목차" })).toHaveText(/^\d+쪽/);

  const chips = outline.getByRole("group", { name: "챕터 상태" });
  await expect(chips.getByRole("button", { name: /초안/ })).toContainText("1");
  await chips.getByRole("button", { name: /초안/ }).click();
  await expect(rows).toHaveCount(1); await expect(rows.first()).toContainText("객체지향");
  await chips.getByRole("button", { name: /검토 대기 있음/ }).click();
  await expect(rows).toHaveCount(1); await expect(rows.first()).toContainText("반복문 프로젝트");
  await chips.getByRole("button", { name: /전체/ }).click();
  await expect(rows).toHaveCount(2);

  // 펼친 페이지마다 유형 표시가 붙습니다(채점·첨부는 해당할 때만).
  await ready.getByRole("button", { name: "반복문 프로젝트 페이지 목차" }).click();
  const pages = ready.getByRole("listitem");
  await expect(pages.first()).toHaveText(/^1\. .+(교재|실습|영상|코드 실습|정리|퀴즈)/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("학습 현황 요약을 못 받으면 목차는 그대로 쓰고 지표 칸만 비운 뒤 다시 불러온다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { includeSecondLessonChapter: true });
  let fail = true;
  await mockLearningSummary(page, { chapters: [{ chapterId: 202, title: "반복문 프로젝트", unitIds: [402] }], students: [{ studentId: 1, name: "김서연", classId: 46007, className: "토요 파이썬", completedUnitIds: [402], lastLearnedAt: "2026-12-01T01:00:00Z", risk: null }] });
  // 나중에 등록한 route가 먼저 처리합니다.
  await page.route("**/api/v1/lesson-collections/601/learning/summary?*", route => fail ? route.fulfill({ status: 500, json: {} }) : route.fallback());
  await page.goto("/lessons?collection=601"); await loginAs(page, "관리자");
  const outline = page.getByRole("region", { name: "챕터 목차" });
  await expect(outline.getByText(/학생 진도를 불러오지 못했습니다\./)).toBeVisible();
  await expect(outline.getByRole("button", { name: "챕터 추가" })).toBeEnabled();
  fail = false;
  await outline.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(outline.getByRole("listitem").filter({ hasText: "반복문 프로젝트" })).toContainText("100%");
});
