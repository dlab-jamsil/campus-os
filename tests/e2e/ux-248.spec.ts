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
    const boxes = await page.locator(".preview-badges > *").evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()));
    for (const [index, box] of boxes.entries()) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
      for (const other of boxes.slice(index + 1)) {
        expect(box.right <= other.left || box.bottom <= other.top).toBeTruthy();
      }
    }
    await page.screenshot({ path: testInfo.outputPath("exam.png") });
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 60000)));
    mock.setAssessmentRemainingSeconds(3);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(timer).toHaveText(/00:00:03/);
    mock.setAssessmentRemainingSeconds(120);
    await page.clock.fastForward(4000);
    await expect(timer).toHaveText(/00:02:00/);
    await page.clock.fastForward(1100);
    await expect(timer).toHaveText(/00:01:59/);
    await page.clock.resume();
    await finish.press("Enter");
    await expect(page.getByRole("dialog", { name: "시험을 종료할까요?" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(finish).toBeEnabled();
  });
}
