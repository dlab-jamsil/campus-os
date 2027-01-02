import type { Page } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";

const item = {
  objectiveKey: "loops", title: "반복문으로 같은 동작 수행하기", fingerprint: "00000000-0000-0000-0000-000000000001",
  rubric: [{ level: 1, label: "도움 필요", descriptor: "반복할 구간을 함께 찾아요." }, { level: 2, label: "스스로 해결", descriptor: "반복 횟수를 스스로 정해요." }],
  evidence: ["CORRECT", "ERROR"].map((status, i) => ({
    unitId: 13 + i, chapterTitle: "반복문", pageTitle: i ? "구구단 만들기" : "수열 출력", blockId: "loop",
    kind: "code", attempts: i + 2, submittedAt: "2026-12-12T01:11:00Z", status,
  })),
  suggestedLevel: null, confirmedLevel: null, note: null, confirmedAt: null,
};
const endpoint = "**/v1/learning-assessments/7001/601**";
async function open(page: Page) {
  await page.route("**/v1/students/7001/learning**", route => route.fulfill({ json: {
    studentId: 7001, studentName: "학생002", today: "2026-12-12",
    collections: [{ collectionId: 601, title: "차근차근 배우는 파이썬" }], pages: item.evidence.map(e => ({
      ...e, collectionIds: [601], lessonId: 400, visitedAt: e.submittedAt, completedAt: null, activeSeconds: null,
      todayActiveSeconds: null, explanationCount: 0, lastExplanationAt: null,
      blocks: [{ ...e, todayAttempts: e.attempts, solvedToday: e.status === "CORRECT" }],
    })),
  } }));
  await page.goto("/students/7001/learning?collectionId=601");
  await loginAs(page, "관리자");
  await page.getByText("학습 목표별 평가").press("Enter");
}

for (const width of [390, 768, 1280]) test(width + "px 평가 근거와 AI 제안을 확인하고 교사가 다른 수준으로 확정한다", async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
  const writes: unknown[] = [];
  await page.route(endpoint, route => {
    const method = route.request().method();
    if (method !== "GET") writes.push(route.request().postDataJSON());
    const result = method === "GET" ? item : method === "PUT" ? { ...item, suggestedLevel: 2, confirmedLevel: 1, note: "반복 구간 지도" } : { ...item, suggestedLevel: 2 };
    return route.fulfill({ json: { items: [result] } });
  });
  await open(page);
  await page.getByText(item.title).press("Enter");
  await expect(page.getByText(/여러 번 시도해 해결/)).toBeVisible();
  await expect(page.getByText(/실행 오류가 난 줄/)).toBeVisible();
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: "AI 제안 받기" }).press("Enter");
  await expect(page.getByText("AI 제안 · 스스로 해결")).toBeVisible();
  await page.getByRole("radio", { name: /도움 필요/ }).press("Space");
  await page.getByLabel("평가 근거").fill("반복 구간 지도");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  if (process.env.CAPTURE_ASSESSMENT) await page.screenshot({ path: "docs/reviews/325/assessment-" + width + ".png", fullPage: true });
  await page.getByRole("button", { name: "평가 확정" }).press("Enter");
  await expect(page.getByRole("button", { name: "취소" })).toBeFocused();
  await page.getByRole("button", { name: "확정하기" }).press("Enter");
  await expect(page.getByText("교사 확정 · 도움 필요")).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  const target = { objectiveKey: item.objectiveKey, fingerprint: item.fingerprint };
  expect(writes).toEqual([target, { ...target, level: 1, note: "반복 구간 지도" }]);
});

test("평가 권한 오류를 복구하고 근거가 없으면 직접 평가와 AI 제안을 제공하지 않는다", async ({ page }) => {
  let allowed = false;
  await page.route(endpoint, route => route.fulfill({ status: allowed ? 200 : 403, json: { items: [{ ...item, evidence: [] }] } }));
  await open(page);
  await expect(page.getByText(/평가 권한과/)).toBeVisible();
  allowed = true;
  await page.getByRole("button", { name: "다시 불러오기" }).click();
  await page.getByText(item.title).click();
  await expect(page.getByText(/기록이 부족합니다/)).toBeVisible();
  await expect(page.getByRole("button", { name: "AI 제안 받기" })).toHaveCount(0);
  await expect(page.getByRole("radio")).toHaveCount(0);
});

test("AI 없이 직접 확정할 때 기록이 변경되면 새 평가를 불러온다", async ({ page }) => {
  let changed = false;
  await page.route(endpoint, route => {
    if (route.request().method() === "PUT") {
      changed = true;
      return route.fulfill({ status: 409, json: {} });
    }
    return route.fulfill({ json: { items: changed ? [] : [item] } });
  });
  await open(page);
  await page.getByText(item.title).click();
  await page.getByRole("radio", { name: /도움 필요/ }).check();
  await page.getByLabel("평가 근거").fill("교사 지도");
  await page.getByRole("button", { name: "평가 확정" }).click();
  await page.getByRole("button", { name: "확정하기" }).click();
  await expect(page.getByText(/학습 기록이나 평가가 바뀌었습니다/)).toBeVisible();
  await page.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(page.getByText(/등록된 평가 기준이 없습니다/)).toBeVisible();
});

test("AI 사용 불가 때에도 입력한 평가를 유지하고 직접 확정한다", async ({ page }) => {
  await page.route(endpoint, route => {
    const method = route.request().method();
    if (method === "POST") return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: { items: [method === "PUT" ? { ...item, confirmedLevel: 2, note: "스스로 해결" } : item] } });
  });
  await open(page);
  await page.getByText(item.title).click();
  await page.getByRole("radio", { name: /스스로 해결/ }).check();
  await page.getByLabel("평가 근거").fill("스스로 해결");
  await page.getByRole("button", { name: "AI 제안 받기" }).click();
  await expect(page.getByText(/AI 제안을 받지 못했습니다/)).toBeVisible();
  await expect(page.getByLabel("평가 근거")).toHaveValue("스스로 해결");
  await page.getByRole("button", { name: "평가 확정" }).click();
  await page.getByRole("button", { name: "확정하기" }).click();
  await expect(page.getByText("교사 확정 · 스스로 해결")).toBeVisible();
});
