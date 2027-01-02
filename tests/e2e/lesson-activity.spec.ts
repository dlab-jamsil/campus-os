import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("교안 조작 전과 30초 유휴 후에는 세지 않고 포커스를 잃으면 남은 시간을 전송한다", async ({ page }) => {
  const events: { activeSeconds: number; eventId: string }[] = [];
  await page.route("**/lessons/201/units/401/activity", route => {
    events.push(route.request().postDataJSON());
    return route.fulfill({ status: 204 });
  });
  await page.goto("/lessons?lesson=201");
  await loginAs(page, "샘플학생01");
  const editor = page.getByLabel("실행할 Python 코드").first();
  await expect(editor).toBeVisible();
  await page.clock.install();
  await page.clock.fastForward(60_000);
  expect(events).toEqual([]);
  const other = await page.context().newPage();
  await other.goto("/favicon.ico");
  await other.evaluate(() => new Promise<void>(ready => {
    void navigator.locks.request("lesson-activity", () => new Promise<void>(() => ready()));
  }));
  await page.bringToFront();
  await editor.press("ArrowRight");
  await page.clock.fastForward(40_000);
  await other.close();
  expect(events).toEqual([]);
  await editor.press("ArrowRight");
  const hasLock = () => page.evaluate(async () => (await navigator.locks.query()).held?.some(lock => lock.name === "lesson-activity") ?? false);
  await expect.poll(hasLock).toBe(true);
  await page.clock.fastForward(65_000);
  await expect.poll(() => events.map(row => row.activeSeconds)).toEqual([30]);
  await expect.poll(hasLock).toBe(false);
  await editor.hover();
  await page.mouse.wheel(0, 100);
  await expect.poll(hasLock).toBe(true);
  await page.clock.fastForward(3_100);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect.poll(() => events.length).toBe(2);
  expect(events[1].activeSeconds).toBeGreaterThanOrEqual(3);
  expect(events[1].eventId).not.toBe(events[0].eventId);
  await page.clock.fastForward(60_000);
  expect(events).toHaveLength(2);
});

test("빈 해설은 제외하고 해설이 보일 때만 기록하며 오류가 나도 읽을 수 있다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { constructorExample: true });
  const events: unknown[] = [];
  await page.route("**/lessons/201/units/401/activity", route => {
    const body = route.request().postDataJSON();
    if (body.explanationBlockId) events.push(body);
    return route.fulfill({ status: 403, json: { message: "권한 없음" } });
  });
  await page.goto("/lessons?lesson=201");
  await loginAs(page, "샘플학생01");
  const runner = page.getByLabel("Python 코드 실행기").first();
  await runner.getByLabel("실행할 Python 코드").fill("print('hello')");
  await runner.getByRole("button", { name: "채점하기", exact: true }).click();
  const guide = page.getByRole("button", { name: "해설", exact: true });
  await guide.click();
  await expect(page.getByText("등록된 해설이 없습니다.")).toBeVisible();
  await page.keyboard.press("Escape");
  expect(events).toHaveLength(0);
  await page.route("**/studio/units/401/guide", route => route.fulfill({ json: { version: 1, explanation: "반복 범위를 확인하세요.", sampleCode: "", instructorNote: "" } }));
  await guide.click();
  await expect.poll(() => events).toEqual([{ eventId: expect.stringMatching(/^[0-9a-f-]{36}$/), activeSeconds: 0, explanationBlockId: "401" }]);
  await expect(page.getByText("반복 범위를 확인하세요.")).toBeVisible();
});
