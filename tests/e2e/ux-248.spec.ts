import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

const start = async (page: import("@playwright/test").Page) => {
  await page.goto("/testing"); await loginAs(page, "샘플학생01");
  await page.getByRole("button", { name: /Python 기초 진단/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "응시 시작", exact: true }).click();
  await expect(page).toHaveURL(/exam\/4001$/);
};
test("저장 응답 중 새 입력은 보존되고 새로고침에도 최신 답안이 복원된다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  let release: () => void = () => {}; let entered: () => void = () => {};
  const started = new Promise<void>((resolve) => { entered = resolve; });
  const held = new Promise<void>((resolve) => { release = resolve; });
  let first = true;
  await page.route("**/assessments/attempts/4001/answer", async (route) => {
    if (first) { first = false; entered(); await held; } await route.fallback();
  });
  await start(page); const code = page.getByLabel("Python 코드 답안");
  await code.fill("print(1)"); await started; await code.fill("print(2)"); release();
  await expect(page.getByText("답안 저장 완료", { exact: true })).toBeVisible();
  await expect(code).toHaveValue("print(2)");
  const saves = mock.getAssessmentMutations().filter((item) => item.path.endsWith("/answer"));
  expect(saves.map((item) => item.body?.version)).toEqual([0, 1]);
  expect(saves.map((item) => item.body?.codeAnswer)).toEqual(["print(1)", "print(2)"]);
  page.once("dialog", (dialog) => dialog.accept()); await page.reload();
  await expect(code).toHaveValue("print(2)");
  await code.focus(); await page.keyboard.press("Tab"); await expect(code).not.toBeFocused();
  await code.focus(); await page.keyboard.press("Shift+Tab"); await expect(code).not.toBeFocused();
});
test("저장 실패 뒤 재시도는 화면의 답안을 유지하고 서버에 저장한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page); let fails = true;
  await page.route("**/assessments/attempts/4001/answer", async (route) => {
    if (fails) { fails = false; return route.fulfill({ status: 503, json: { message: "일시적인 저장 실패" } }); } await route.fallback();
  });
  await start(page); await page.getByLabel("Python 코드 답안").fill("print('유지')");
  await expect(page.getByText(/답안 저장에 실패했습니다/)).toBeVisible();
  await expect(page.getByLabel("Python 코드 답안")).toHaveValue("print('유지')");
  await page.getByRole("button", { name: "답안 저장 다시 시도" }).click();
  await expect(page.getByText("답안 저장 완료", { exact: true })).toBeVisible();
  expect(mock.getAssessmentMutations().at(-1)?.body?.codeAnswer).toBe("print('유지')");
});

for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
  test(`기기 시각과 무관하게 서버 잔여 시간으로 응시하고 탭 복귀와 만료 때 다시 맞춘다 (${width})`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await page.unroute("**/api/v1/**");
    const mock = await installAuthMock(page);
    await page.clock.install({ time: new Date(width === 768 ? "2026-08-24T05:00:00Z" : "2026-08-25T05:01:00Z") });
    await start(page);
    const timer = page.getByText(/남은 시간 00:/);
    await expect(timer).toHaveText(/00:(30:00|29:59)/);
    await page.getByRole("button", { name: /1student/ }).click();
    await page.getByLabel("Python 코드 답안").fill("print(1)");
    const buttons = page.getByRole("button", { name: "시험 종료" });
    const finish = buttons.first();
    await expect(finish).toBeEnabled();
    await expect(page.getByText("답안 저장 완료", { exact: true })).toBeVisible();
    await finish.focus();
    await expect(finish).toBeFocused();
    for (const button of [finish, buttons.last()]) {
      const box = (await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    const boxes = await page.locator(".preview-badges > *:visible").evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()));
    expect(boxes).toHaveLength(width === 390 ? 2 : 4);
    const topButton = boxes.at(-1);
    for (const badge of boxes.slice(0, -1)) {
      expect(badge.height).toBe(32);
      expect(badge.y + badge.height / 2).toBeCloseTo(topButton.y + topButton.height / 2, 0);
    }
    for (const [index, box] of boxes.entries()) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
      for (const other of boxes.slice(index + 1)) {
        expect(box.right <= other.left || box.bottom <= other.top).toBeTruthy();
      }
    }
    await page.screenshot({ path: testInfo.outputPath("exam.png") });
    const serverNow = Date.parse(width === 768 ? "2026-08-24T05:05:00Z" : "2026-08-25T05:05:00Z");
    await page.clock.pauseAt(new Date(serverNow));
    mock.setAssessmentRemainingSeconds(86401, serverNow);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    const deadline = page.getByText(width === 768 ? "제출 기한 8월 25일 14:05" : "제출 기한 8월 26일 14:05");
    await expect(deadline).toBeVisible();
    const deadlineBox = (await deadline.boundingBox())!;
    const finishBox = (await finish.boundingBox())!;
    expect(deadlineBox.x + deadlineBox.width).toBeLessThan(finishBox.x);
    expect(deadlineBox.y + deadlineBox.height / 2).toBeCloseTo(finishBox.y + finishBox.height / 2, 0);
    await page.screenshot({ path: testInfo.outputPath("deadline-" + width + ".png") });
    await page.clock.fastForward(1000);
    await expect(page.getByText("남은 시간 24:00:00")).toBeVisible();
    mock.setAssessmentRemainingSeconds(3, serverNow + 1000);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(timer).toHaveText(/00:00:03/);
    mock.setAssessmentRemainingSeconds(120, serverNow + 5000);
    await page.clock.fastForward(4000);
    await expect(timer).toHaveText(/00:02:00/);
    await page.clock.fastForward(1100);
    await expect(timer).toHaveText(/00:01:59/);
    await page.clock.resume();
    await finish.press("Enter");
    await expect(page.getByRole("dialog", { name: "시험을 종료할까요?" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(finish).toBeEnabled();
    await finish.press("Enter");
    await page.getByRole("button", { name: "답안 제출", exact: true }).click();
    const summary = page.getByText("자동 채점 0/5점");
    const review = page.getByText("코드 1문항(10점) 선생님 검토 중");
    await expect(review).toBeVisible();
    await expect(page.getByText("검토가 끝나면 최종 점수를 보여 드려요.")).toBeVisible();
    const scoreBox = (await summary.boundingBox())!;
    const reviewBox = (await review.boundingBox())!;
    expect(scoreBox.y + scoreBox.height).toBeLessThan(reviewBox.y);
    expect(reviewBox.x).toBeGreaterThanOrEqual(0);
    expect(reviewBox.x + reviewBox.width).toBeLessThanOrEqual(width);
    await expect(page.getByRole("button", { name: "안내 닫기" })).toBeHidden({ timeout: 10000 });
    await page.screenshot({ path: testInfo.outputPath("review-" + width + ".png"), fullPage: true });
  });
}

const attemptUrl = "**/assessments/attempts/4001";

test("0초에 시간 확인이 실패하면 한 번 자동 재시도하고 직접 다시 확인할 수 있다", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  mock.setAssessmentRemainingSeconds(1);
  let calls = 0;
  await page.route(attemptUrl, route => ++calls <= 2 ? route.abort() : route.fallback());
  await start(page);
  await expect(page.getByText("남은 시간을 다시 확인하고 있어요")).toBeVisible();
  await expect(page.getByText("시간을 확인하지 못했어요")).toBeVisible();
  expect(calls).toBe(2);
  await expect(page.getByLabel("Python 코드 답안")).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath("retry.png") });
  mock.setAssessmentRemainingSeconds(120);
  await page.getByRole("button", { name: "다시 확인", exact: true }).click();
  await expect(page.getByLabel("Python 코드 답안")).toBeEnabled();
});

test("탭 복귀 조회가 답안 저장보다 늦게 도착해도 최신 응시 버전을 유지한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  const started = page.waitForResponse("**/assessments/1001/attempts");
  await start(page);
  const stale = await (await started).json();
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route(attemptUrl, async route => {
    await held;
    await route.fulfill({ json: { ...stale, remainingSeconds: 10 } });
  });
  const request = page.waitForRequest(attemptUrl);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await request;
  await page.getByRole("button", { name: /1student/ }).click();
  await expect(page.getByText("답안 저장 완료", { exact: true })).toBeVisible();
  const response = page.waitForResponse(attemptUrl);
  release();
  await (await response).finished();
  await page.getByLabel("Python 코드 답안").fill("print(2)");
  await expect(page.getByText("답안 저장 완료", { exact: true })).toBeVisible();
  expect(mock.getAssessmentMutations().filter(item => item.path.endsWith("/answer")).map(item => item.body?.version)).toEqual([0, 1]);
});

test("탭 복귀 조회가 실패해도 기존 제출 오류가 남는다", async ({ page }) => {
  await start(page);
  await page.route("**/assessments/attempts/4001/submit", route => route.fulfill({ status: 503, json: { message: "제출 실패" } }));
  await page.getByRole("button", { name: /1student/ }).click();
  await page.getByLabel("Python 코드 답안").fill("print(1)");
  await page.getByRole("button", { name: "시험 종료" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "답안 제출" }).click();
  const alert = page.getByRole("article").getByRole("alert");
  await expect(alert).toBeVisible();
  const original = (await alert.textContent())!;
  await page.route(attemptUrl, route => route.abort());
  const failed = page.waitForEvent("requestfailed", request => request.url().endsWith("/attempts/4001"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await failed;
  await expect(alert).toHaveText(original);
  await expect(page.getByLabel("Python 코드 답안")).toBeEnabled();
});

test("정오 판정 없이 채점한 답안도 부여 점수와 최종 비율을 표시한다", async ({ page }) => {
  const started = page.waitForResponse("**/assessments/1001/attempts");
  await start(page);
  const attempt = await (await started).json();
  await page.route("**/assessments/attempts/4001/submit", route => route.fulfill({ json: {
    ...attempt, status: "GRADED", score: 13, maximumScore: 15, remainingSeconds: 0,
    answers: [
      { questionId: 3001, selectedOptionId: 3101, textAnswer: null, codeAnswer: null, gradingStatus: "AUTO_GRADED", correct: true, awardedPoints: 5 },
      { questionId: 3002, selectedOptionId: null, textAnswer: null, codeAnswer: "print(1)", gradingStatus: "MANUALLY_GRADED", correct: null, awardedPoints: 8 },
    ],
  } }));
  await page.getByRole("button", { name: /student_name/ }).click();
  await page.getByLabel("Python 코드 답안").fill("print(1)");
  await page.getByRole("button", { name: "시험 종료" }).first().click();
  await page.getByRole("button", { name: "답안 제출", exact: true }).click();
  await expect(page.getByText("13/15점")).toBeVisible();
  const code = page.getByRole("article").filter({ hasText: "print(1)" });
  await expect(code.getByText("채점 완료")).toBeVisible();
  await expect(code.getByText("8/10점")).toBeVisible();
  await expect(page.getByText("87%")).toBeVisible();
  await expect(page.getByText(/검토 중/)).toHaveCount(0);
});

test("기한이 이미 지났거나 서버 잔여 시간과 다르면 일·시간으로 표시하고 다음 해 기한에는 연도를 붙인다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  const now = Date.parse("2026-12-31T05:00:00Z");
  await page.clock.install({ time: new Date(now - 60_000) });
  await start(page);
  await page.clock.pauseAt(new Date(now));
  for (const [hours, skew] of [[26, -48], [27, 2], [28, 0]]) {
    mock.setAssessmentRemainingSeconds(hours * 3600, now + skew * 3600000);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    const label = skew ? `남은 시간 1일 ${hours - 24}시간` : "제출 기한 2027년 1월 1일 18:00";
    await expect(page.getByText(label)).toBeVisible();
    await expect(page.getByLabel("Python 코드 답안")).toBeEnabled();
  }
});
