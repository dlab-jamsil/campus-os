import { mkdir } from "node:fs/promises";
import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installCurriculumBoardMock } from "./support/curriculum-board-fixture";
import type { Page } from "@playwright/test";

const condition = { nodeId: "pas1", nextNodeId: "pas2", description: "기초 실습을 마치고 조건과 반복을 설명할 수 있어요.", minCompletedLessonCount: 3, minDiagnosticScorePercent: 70, version: 1, updatedAt: "2026-12-10T08:00:00Z" };
const progress = { condition, completedLessonCount: 2, completedLessonMet: false, bestDiagnosticScorePercent: 80, diagnosticScoreMet: true, quantitativeMet: false };
async function conditions(page: Page, conflict = false) {
  let saved: typeof condition | null = null;
  const writes: { method: string; body: any; version: string | null }[] = [];
  await page.route("**/api/v1/curriculum/level-up-conditions**", async route => {
    const req = route.request(), method = req.method();
    if (method === "GET") return route.fulfill({ json: saved ? [saved] : [] });
    if (conflict) { conflict = false; saved = { ...condition, description: "다른 관리자의 최신 조건", version: 2 }; return route.fulfill({ status: 409, json: { code: "LEVEL_UP_CONDITION_CONFLICT", message: "conflict" } }); }
    writes.push({ method, body: method === "DELETE" ? null : req.postDataJSON(), version: new URL(req.url()).searchParams.get("version") });
    if (method === "DELETE") { saved = null; return route.fulfill({ status: 204 }); }
    saved = { ...condition, ...req.postDataJSON(), version: (saved?.version ?? 0) + 1 };
    return route.fulfill({ json: saved });
  });
  return writes;
}

test("관리자가 조건을 등록·수정·삭제하며 최신 version을 전달한다", async ({ page }) => {
  await installCurriculumBoardMock(page); const writes = await conditions(page);
  await page.goto("/curriculum?node=pas1"); await loginAs(page, "관리자");
  const editor = page.getByRole("region", { name: "레벨업 조건 관리" });
  await editor.getByLabel("조건 설명").fill(condition.description);
  await editor.getByLabel("다음 과정").selectOption("pas2");
  await editor.getByLabel("완료 교안 수").fill("3"); await editor.getByLabel("진단 최소 점수").fill("70");
  await editor.getByRole("button", { name: "조건 저장" }).click();
  await expect(editor.getByRole("button", { name: "조건 삭제", exact: true })).toBeVisible();
  expect(writes[0]).toMatchObject({ method: "POST", body: { nodeId: "pas1", minCompletedLessonCount: 3, minDiagnosticScorePercent: 70 } });
  await editor.getByLabel("완료 교안 수").fill(""); await editor.getByLabel("진단 최소 점수").fill("0");
  await editor.getByRole("button", { name: "조건 저장" }).click();
  await expect.poll(() => writes.length).toBe(2);
  expect(writes[1]).toMatchObject({ method: "PUT", body: { version: 1, minCompletedLessonCount: null, minDiagnosticScorePercent: 0 } });
  await expect(editor.getByLabel("진단 최소 점수")).toHaveValue("0");
  await editor.getByRole("button", { name: "조건 삭제", exact: true }).click(); await editor.getByRole("button", { name: "삭제 확인" }).click();
  await expect(editor.getByRole("button", { name: "조건 삭제", exact: true })).toHaveCount(0);
  expect(writes[2]).toMatchObject({ method: "DELETE", version: "2" });
});

test("409 충돌은 입력을 보존하고 명시적 최신 조회 뒤 다시 편집한다", async ({ page }) => {
  await installCurriculumBoardMock(page); const writes = await conditions(page, true);
  await page.goto("/curriculum?node=pas1"); await loginAs(page, "관리자");
  const editor = page.getByRole("region", { name: "레벨업 조건 관리" });
  await editor.getByLabel("조건 설명").fill("내가 입력한 조건"); await editor.getByRole("button", { name: "조건 저장" }).click();
  await expect(editor.getByRole("alert")).toContainText("입력은 유지됩니다");
  await expect(editor.getByLabel("조건 설명")).toHaveValue("내가 입력한 조건");
  await expect(editor.getByRole("button", { name: "조건 저장" })).toBeDisabled(); expect(writes).toHaveLength(0);
  await editor.getByRole("button", { name: "입력 버리고 최신 조건 불러오기" }).click();
  await expect(editor.getByLabel("조건 설명")).toHaveValue("다른 관리자의 최신 조건");
  await expect(editor.getByRole("button", { name: "조건 저장" })).toBeEnabled();
});

for (const width of [1280, 768, 390]) test(`학생 조건 충족 현황과 관리자 편집 ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
  await installCurriculumBoardMock(page, { placement: { levelUp: progress } });
  await page.goto("/progress"); await loginAs(page, "샘플학생01");
  const section = page.getByRole("region", { name: "레벨업 조건 충족 현황" });
  await expect(section).toContainText("완료 교안 2/3개 · 미충족");
  await expect(section).toContainText("진단 최고 점수 80% · 기준 70% 이상 · 충족");
  await expect(page.getByRole("region", { name: "레벨업 조건 관리" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.CAPTURE_REVIEW) { await mkdir("docs/reviews/599-learning", { recursive: true }); await page.screenshot({ path: `docs/reviews/599-learning/student-${width}.png`, fullPage: true }); }
});

test("전체 배치 요약은 현재 페이지보다 큰 집계와 검색 필터를 표시한다", async ({ page }) => {
  await installCurriculumBoardMock(page); const queries: URLSearchParams[] = [];
  await page.route("**/api/v1/curriculum/placement-summary?*", route => {
    const params = new URL(route.request().url()).searchParams; queries.push(params);
    return route.fulfill({ json: { members: params.get("page") === "1" ? [{ studentId: 4, name: "샘플학생01", grade: "초4" }] : [], studentCount: 100, unplacedCount: 17, nodes: [{ nodeId: "pas1", studentCount: 83 }] } });
  });
  await page.goto("/curriculum?view=placements"); await loginAs(page, "관리자");
  const section = page.getByRole("region", { name: "전체 배치 요약" });
  await expect(section).toContainText("미배치 17명");
  await expect(section).toContainText("Python AI Studio 1 83명");
  await section.getByRole("button", { name: /Python AI Studio 1/ }).click();
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "샘플학생01" })).toBeVisible();
  expect(queries.at(-1)?.get("node")).toBe("pas1");
  await page.getByPlaceholder("학생 이름").fill("샘플");
  await expect.poll(() => queries.at(-1)?.get("keyword")).toBe("샘플");
  expect(queries.at(-1)?.get("page")).toBe("0");
});

const scoredAssignment = { id: 5001, assessmentId: 1001, assessmentTitle: "Python 기초 진단", assessmentDescription: null, studentId: 4, status: "COMPLETED", assignedAt: "2026-12-01T00:00:00Z", availableFrom: null, dueAt: null, durationMinutes: 30, questionCount: 2, attemptId: 4001, attemptStatus: "GRADED", startedAt: null, expiresAt: null, remainingSeconds: 0, version: 1, score: 12, maximumScore: 20, recommendedStageId: 91 };
for (const recommendedStageId of [91, 999]) test(`학생 프로필 진단 점수와 읽을 수 있는 추천 단계 ${recommendedStageId}`, async ({ page }) => {
  await page.route("**/api/v1/assessments/assignments/students/4", route => route.fulfill({ json: [{ ...scoredAssignment, recommendedStageId }] }));
  await page.goto("/students?student=4&view=profile"); await loginAs(page, "관리자");
  const section = page.getByRole("region", { name: "최근 진단", exact: true });
  await expect(section).toContainText("진단 점수 12/20");
  if (recommendedStageId === 91) await expect(section).toContainText("추천 단계: Python C1");
  else await expect(section).not.toContainText("추천 단계:");
  await expect(section).not.toContainText("연결 확인 필요");
});
test("학생 진단 화면은 점수를 보여 주고 이름이 없는 추천은 숨긴다", async ({ page }) => {
  await page.route("**/api/v1/assessments/assignments/mine", route => route.fulfill({ json: [scoredAssignment] }));
  await page.goto("/testing"); await loginAs(page, "샘플학생01");
  await expect(page.getByText("점수 12/20", { exact: true })).toBeVisible();
  await expect(page.getByText(/추천 단계:/)).toHaveCount(0);
});
for (const width of [1280, 768, 390]) test(`관리자 조건 편집 배치와 입력 정렬 ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
  await installCurriculumBoardMock(page);
  await page.route("**/api/v1/curriculum/level-up-conditions", route => route.fulfill({ json: [condition] }));
  await page.goto("/curriculum?node=pas1"); await loginAs(page, "관리자");
  const editor = page.getByRole("region", { name: "레벨업 조건 관리" });
  await expect(editor.getByLabel("조건 설명")).toHaveValue(condition.description);
  await editor.scrollIntoViewIfNeeded();
  const fields = await editor.locator('input').evaluateAll(inputs => inputs.map(input => { const r = input.getBoundingClientRect(); return { top: r.top, height: r.height }; }));
  expect(fields.every(field => field.height >= 40)).toBe(true);
  if (width > 600) expect(fields[0].top).toBe(fields[1].top);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.CAPTURE_REVIEW) { await mkdir("docs/reviews/599-learning", { recursive: true }); await page.screenshot({ path: `docs/reviews/599-learning/admin-${width}.png` }); }
});
test("배치 요약 실패는 0으로 표시하지 않고 다시 조회한다", async ({ page }) => {
  await installCurriculumBoardMock(page); let fail = true;
  await page.route("**/api/v1/curriculum/placement-summary?*", route => fail ? route.fulfill({ status: 500, json: { message: "retry" } }) : route.fulfill({ json: { members: [], studentCount: 3, unplacedCount: 1, nodes: [] } }));
  await page.goto("/curriculum?view=placements"); await loginAs(page, "관리자");
  const region = page.getByRole("region", { name: "전체 배치 요약" });
  await expect(region.getByRole("alert")).toBeVisible(); await expect(region).not.toContainText("미배치 0명");
  fail = false; await region.getByRole("button", { name: "요약 다시 불러오기" }).click();
  await expect(region).toContainText("미배치 1명");
});

for (const surface of ["profile", "testing"] as const) {
  for (const recommendedNodeName of ["Python AI Studio 1", null]) {
    test(`학생 진단 추천 과정 우선 표시 ${surface} ${recommendedNodeName ?? "null"}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      const endpoint = surface === "profile" ? "students/4" : "mine";
      await page.route(`**/api/v1/assessments/assignments/${endpoint}`, route => route.fulfill({ json: [{ ...scoredAssignment, recommendedNodeId: recommendedNodeName ? "pas1" : null, recommendedNodeName }] }));
      await page.goto(surface === "profile" ? "/students?student=4&view=profile" : "/testing");
      await loginAs(page, surface === "profile" ? "관리자" : "샘플학생01");
      const section = surface === "profile" ? page.getByRole("region", { name: "최근 진단", exact: true }) : page.getByRole("button", { name: /Python 기초 진단/ });
      await expect(section).toContainText("12/20");
      if (recommendedNodeName) {
        await expect(section).toContainText(`추천 과정: ${recommendedNodeName}`);
        await expect(section).not.toContainText("추천 단계:");
      } else if (surface === "profile") {
        await expect(section).toContainText("추천 단계: Python C1");
        await expect(section).not.toContainText("추천 과정:");
      } else {
        await expect(section).not.toContainText("추천");
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (process.env.CAPTURE_RECOMMENDED_NODE && surface === "profile" && recommendedNodeName) {
        await section.scrollIntoViewIfNeeded();
        await mkdir("docs/reviews/598-recommended-node", { recursive: true });
        await page.screenshot({ path: "docs/reviews/598-recommended-node/summary-1280.png" });
      }
    });
  }
}

test("동시 수강 중인 과정은 레벨업 조건에서도 다음 과정으로 안내하지 않는다", async ({ page }) => {
  await installCurriculumBoardMock(page, { placement: { currentNodeId: "pas1", enrolledNodeIds: ["pas1", "pas2"], levelUp: progress } });
  await page.goto("/progress"); await loginAs(page, "샘플학생01");
  const summary = page.getByRole("region", { name: "지금 배우는 과정" });
  await expect(summary).toContainText(condition.description);
  await expect(summary).not.toContainText("다음 과정");
});
