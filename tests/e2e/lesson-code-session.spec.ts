import { showReaderPane } from "./support/lesson-reader-pane";
import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`Python은 실행 중 입력을 받고 종료 뒤 다시 실행한다 (${viewport.width})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.route("**/api/v1/lesson-code-runtimes", route => route.fulfill({ json: [{ version: "2026-09-01", language: "python", mode: "execution", available: true, interactive: true, failureCode: null, limits: {} }] }));
    let connections = 0;
    await page.route("**/api/v1/lessons/*/code-sessions", route => {
      expect(route.request().postDataJSON()).toMatchObject({ unitId: 401, gui: false, screen: [1024, 768] });
      return route.fulfill({ json: { ticket: "a".repeat(43), websocketPath: "/v1/lesson-code-sessions/ws", expiresInSeconds: 60 } });
    });
    await page.routeWebSocket("**/v1/lesson-code-sessions/ws", ws => {
      connections += 1;
      ws.send(JSON.stringify({ type: "ready", gui: false }));
      ws.send(JSON.stringify({ type: "stdout", text: "이름: " }));
      ws.onMessage(message => {
        const value = JSON.parse(String(message));
        if (value.type === "stdin") {
          expect(value.text).toBe("학생\n");
          ws.send(JSON.stringify({ type: "stdout", text: "안녕 학생\n" }));
          ws.send(JSON.stringify({ type: "exit", code: 0, reason: "exit" }));
        }
      });
    });
    await page.goto("/login"); await loginAs(page, "샘플학생01");
    await page.goto("/lessons?lesson=201");
    const runner = page.getByLabel("Python 코드 실행기").first();
    await showReaderPane(page);
    await runner.getByLabel("실행할 Python 코드").fill("name = input('이름: '); print(name)");
    await runner.getByRole("button", { name: "실행", exact: true }).click();
    await expect(runner.getByLabel("터미널")).toContainText("이름:");
    await expect(runner.getByRole("button", { name: "채점하기", exact: true })).toBeDisabled();
    await runner.getByLabel("콘솔 입력", { exact: true }).fill("학생");
    await runner.getByLabel("콘솔 입력", { exact: true }).press("Enter");
    await expect(runner.getByLabel("터미널")).toContainText("이름: 학생\n안녕 학생");
    await expect(runner.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
    await runner.getByRole("button", { name: "실행", exact: true }).click();
    await runner.getByRole("button", { name: "중지", exact: true }).click();
    await expect(runner.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
    expect(connections).toBe(2);
    await runner.getByText("실행 설정", { exact: true }).click();
    await runner.getByLabel("turtle · tkinter 화면 사용").check();
    await runner.getByLabel("실행 화면 해상도").selectOption("800,600");
    await runner.getByText("실행 설정", { exact: true }).click();
    const divider = runner.getByRole("separator", { name: "코드와 결과 영역 크기 조절" });
    const before = await runner.getByRole("tablist", { name: "실행 결과 보기" }).boundingBox();
    await divider.focus(); await divider.press("ArrowUp");
    await expect(divider).toHaveAttribute("aria-valuenow", "50");
    const after = await runner.getByRole("tablist", { name: "실행 결과 보기" }).boundingBox();
    expect(after!.y).toBeLessThan(before!.y);
    await runner.getByRole("tab", { name: "실행 화면", exact: true }).click();
    await expect(runner.getByRole("tab", { name: "실행 화면", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(runner.getByLabel("터미널")).not.toBeVisible();
    await runner.getByRole("button", { name: "결과 확대", exact: true }).click();
    await expect(runner.getByLabel("실행할 Python 코드")).not.toBeVisible();
    await expect(runner.getByRole("button", { name: "실행", exact: true })).toBeVisible();
    const actions = await runner.getByRole("button", { name: "실행", exact: true }).boundingBox();
    const resultTabs = await runner.getByRole("tablist", { name: "실행 결과 보기" }).boundingBox();
    expect(resultTabs!.y).toBeGreaterThanOrEqual(actions!.y + actions!.height);
    await runner.getByRole("button", { name: "결과 축소", exact: true }).click();
    await expect(runner.getByLabel("실행할 Python 코드")).toBeVisible();
    const panel = await runner.getByLabel("Python 실행 화면", { exact: true }).boundingBox();
    expect(panel!.width).toBeLessThanOrEqual(viewport.width);
    for (const name of ["실행", "채점하기"]) {
      const box = await runner.getByRole("button", { name, exact: true }).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("실행 연결이 끊겨도 코드를 보존하며 자동 재실행하지 않는다", async ({ page }) => {
  await page.route("**/api/v1/lesson-code-runtimes", route => route.fulfill({ json: [{ version: "2026-09-01", language: "python", mode: "execution", available: true, interactive: true, failureCode: null, limits: {} }] }));
  let tickets = 0;
  await page.route("**/api/v1/lessons/*/code-sessions", route => { tickets += 1; return route.fulfill({ json: { ticket: "a".repeat(43), websocketPath: "/v1/lesson-code-sessions/ws", expiresInSeconds: 60 } }); });
  await page.routeWebSocket("**/v1/lesson-code-sessions/ws", ws => { ws.send('{"type":"ready"}'); ws.close(); });
  await page.goto("/login"); await loginAs(page, "샘플학생01"); await page.goto("/lessons?lesson=201");
  const runner = page.getByLabel("Python 코드 실행기").first();
  await runner.getByLabel("실행할 Python 코드").fill("input('보존')");
  await runner.getByRole("button", { name: "실행", exact: true }).click();
  await expect(runner.getByRole("region", { name: "실행 결과", exact: true }).getByRole("status")).toContainText("다시 실행");
  await expect(runner.getByLabel("실행할 Python 코드")).toHaveText("input('보존')");
  expect(tickets).toBe(1);
});
