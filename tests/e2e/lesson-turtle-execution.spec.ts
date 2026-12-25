import type { Locator, Page, WebSocketRoute } from "@playwright/test";
import { expect, loginWithCredentials, test } from "./support/core-flow-fixture";
import { showReaderPane } from "./support/lesson-reader-pane";
import { reviewCapture } from "./support/review-capture";

const editorCode = (editor: Locator) => editor.evaluate(element => {
  const clone = element.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".cm-ySelectionCaret").forEach(node => node.remove());
  return [...clone.querySelectorAll(".cm-line")].map(line => line.textContent ?? "").join("\n");
});

// A real RFB handshake and framebuffer exercise noVNC without a Python server.
function screenServer(ws: WebSocketRoute) {
  let phase = 0;
  ws.send('{"type":"ready","gui":true}');
  ws.send(Buffer.from("RFB 003.008\n"));
  ws.onMessage(message => {
    if (typeof message === "string") return;
    if (phase++ === 0) ws.send(Buffer.from([1, 1]));
    else if (phase === 2) ws.send(Buffer.alloc(4));
    else if (phase === 3) {
      const init = Buffer.alloc(28);
      init.writeUInt16BE(64, 0); init.writeUInt16BE(48, 2);
      Buffer.from([32, 24, 0, 1, 0, 255, 0, 255, 0, 255, 0, 8, 16, 0, 0, 0]).copy(init, 4);
      init.writeUInt32BE(4, 20); init.write("test", 24);
      ws.send(init);
      const frame = Buffer.alloc(16 + 64 * 48 * 4);
      frame.writeUInt16BE(1, 2); frame.writeUInt16BE(64, 8); frame.writeUInt16BE(48, 10);
      for (let i = 16; i < frame.length; i += 4) { frame[i] = 30; frame[i + 1] = 180; frame[i + 2] = 80; }
      ws.send(frame);
    }
  });
}

async function interactiveRunner(page: Page) {
  await page.route("**/api/v1/lesson-code-runtimes", route => route.fulfill({ json: [{ version: "2026-09-01", language: "python", mode: "execution", available: true, interactive: true, failureCode: null, limits: {} }] }));
  await page.goto("/login");
  await loginWithCredentials(page, "sample-student");
  await page.goto("/lessons?lesson=201");
  await showReaderPane(page);
  return page.getByLabel("Python 코드 실행기").first();
}

test("편집한 터틀 코드로 실행하면 그래픽 환경을 함께 요청한다", async ({ page }) => {
  let request: { gui: boolean; code: string } | undefined;
  await page.route("**/api/v1/lessons/*/code-sessions", route => {
    request = route.request().postDataJSON();
    return route.fulfill({ json: { ticket: "a".repeat(43), websocketPath: "/v1/lesson-code-sessions/ws", expiresInSeconds: 60 } });
  });
  await page.routeWebSocket("**/v1/lesson-code-sessions/ws", ws => ws.send('{"type":"ready","gui":true}'));
  const runner = await interactiveRunner(page);
  const code = "import turtle\nturtle.forward(50)\nturtle.done()";
  await runner.getByLabel("실행할 Python 코드").fill(code);
  await runner.getByRole("button", { name: "실행", exact: true }).click();
  await expect.poll(() => request).toMatchObject({ gui: true, code });
  await expect(runner.getByRole("tab", { name: "실행 화면", exact: true })).toHaveAttribute("aria-selected", "true");
  await runner.getByRole("button", { name: "중지", exact: true }).click();
});

for (const width of [1280, 768, 390]) {
  test(`${width}px 그래픽 실행 실패는 현재 결과 영역에서 이유를 확인하고 다시 실행한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await page.route("**/api/v1/lessons/*/code-sessions", route => route.fulfill({ json: { ticket: "a".repeat(43), websocketPath: "/v1/lesson-code-sessions/ws", expiresInSeconds: 60 } }));
    let runs = 0;
    await page.routeWebSocket("**/v1/lesson-code-sessions/ws", ws => {
      runs += 1;
      ws.send('{"type":"ready","gui":true}');
      ws.send(JSON.stringify({ type: "stdout", text: runs === 1 ? "NameError: name 'turtel' is not defined\n" : "다시 실행했습니다.\n" }));
      ws.send(JSON.stringify({ type: "exit", code: runs === 1 ? 1 : 0, reason: "exit" }));
    });
    const runner = await interactiveRunner(page);
    const code = "import turtle\nturtel.forward(50)";
    await runner.getByLabel("실행할 Python 코드").fill(code);
    await runner.getByText("실행 설정", { exact: true }).click();
    await runner.getByLabel("turtle · tkinter 화면 사용").check();
    await runner.getByText("실행 설정", { exact: true }).click();
    await runner.getByRole("button", { name: "실행", exact: true }).click();
    await expect(runner.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
    await expect(runner.getByRole("status").filter({ hasText: "코드 실행 중 오류가 발생했습니다." })).toBeVisible();
    await expect(runner.getByRole("tab", { name: "실행 화면", exact: true })).toHaveAttribute("aria-selected", "true");
    await runner.getByRole("button", { name: "오류 내용 보기" }).click();
    await expect(runner.getByLabel("터미널")).toContainText("NameError");
    await expect(runner.getByLabel("터미널")).toBeVisible();
    await expect(runner.getByLabel("실행할 Python 코드").locator(".cm-line")).toHaveText(code.split("\n"));
    const status = runner.getByRole("region", { name: "실행 결과", exact: true }).getByRole("status");
    const statusBox = (await status.boundingBox())!;
    const tabsBox = (await runner.getByRole("tablist").boundingBox())!;
    expect(statusBox.y).toBeGreaterThanOrEqual(tabsBox.y + tabsBox.height);
    expect(statusBox.x + statusBox.width).toBeLessThanOrEqual(width);
    await page.screenshot({ path: reviewCapture(`420-turtle/error-${width}.png`) });
    await runner.getByRole("button", { name: "결과 확대" }).click();
    await runner.getByRole("button", { name: "코드 수정" }).click();
    await expect(runner.getByLabel("실행할 Python 코드")).toBeFocused();
    if (width === 1280) {
      await runner.getByRole("button", { name: "초기화", exact: true }).click();
      await expect(status).toHaveAttribute("data-error", "false");
    }
    await runner.getByLabel("실행할 Python 코드").fill("import turtle\nturtle.forward(50)");
    await runner.getByRole("button", { name: "실행", exact: true }).click();
    await expect(status).toHaveText("실행이 끝났습니다.");
    await expect(status).toHaveAttribute("data-error", "false");
    expect(runs).toBe(2);
  });
}

test("저장된 터틀 코드를 다시 열어도 GUI를 감지하고 수동 선택은 편집 후에도 유지한다", async ({ page }) => {
  const settings: boolean[] = [];
  await page.route("**/api/v1/lessons/*/code-sessions", route => {
    settings.push(route.request().postDataJSON().gui);
    return route.fulfill({ json: { ticket: "a".repeat(43), websocketPath: "/v1/lesson-code-sessions/ws", expiresInSeconds: 60 } });
  });
  await page.routeWebSocket("**/v1/lesson-code-sessions/ws", ws => ws.send('{"type":"ready"}'));
  const runner = await interactiveRunner(page);
  const code = "from turtle import *\nforward(50)\ndone()";
  const editor = runner.getByLabel("실행할 Python 코드");
  const saved = runner.getByText("코드 저장됨", { exact: true });
  // The initial example is replaced when the shared workspace binds to CodeMirror.
  await saved.waitFor();
  await editor.fill(code);
  await expect.poll(() => editorCode(editor)).toBe(code);
  await expect(saved).toBeVisible();
  await page.reload();
  await saved.waitFor();
  await expect.poll(() => editorCode(editor)).toBe(code);
  await runner.getByRole("button", { name: "실행", exact: true }).click();
  await expect.poll(() => settings).toEqual([true]);
  await runner.getByRole("button", { name: "중지", exact: true }).click();
  await runner.getByText("실행 설정", { exact: true }).click();
  await runner.getByLabel("turtle · tkinter 화면 사용").uncheck();
  await runner.getByLabel("실행할 Python 코드").press("ControlOrMeta+A");
  await page.keyboard.insertText(code + "\n# 다시 실행");
  await expect(runner.getByLabel("turtle · tkinter 화면 사용")).not.toBeChecked();
  await runner.getByRole("button", { name: "실행", exact: true }).click();
  await expect.poll(() => settings).toEqual([true, false]);
  await runner.getByRole("button", { name: "중지", exact: true }).click();
});

test("그래픽 연결 준비가 끝나지 않아도 실패 이유와 재실행 버튼을 표시한다", async ({ page }) => {
  await page.route("**/api/v1/lessons/*/code-sessions", route => route.fulfill({ json: { ticket: "a".repeat(43), websocketPath: "/v1/lesson-code-sessions/ws", expiresInSeconds: 60 } }));
  let connected = false;
  await page.routeWebSocket("**/v1/lesson-code-sessions/ws", () => { connected = true; });
  const runner = await interactiveRunner(page);
  await runner.getByLabel("실행할 Python 코드").fill("import turtle\nturtle.done()");
  await page.clock.install();
  await runner.getByRole("button", { name: "실행", exact: true }).click();
  await expect.poll(() => connected).toBe(true);
  const status = runner.getByRole("region", { name: "실행 결과", exact: true }).getByRole("status");
  await expect(status).toBeVisible();
  await expect(status).toContainText("준비하고 있습니다");
  await page.clock.fastForward(40_001);
  await expect(status).toContainText("연결하지 못했습니다. 다시 실행");
  await expect(status).toHaveAttribute("data-error", "true");
  await expect(runner.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
});

test("그래픽 프레임은 표시되고 탭 전환과 중지 뒤 새 실행을 유지한다", async ({ page }) => {
  await page.route("**/api/v1/lessons/*/code-sessions", route => route.fulfill({ json: { ticket: "a".repeat(43), websocketPath: "/v1/lesson-code-sessions/ws", expiresInSeconds: 60 } }));
  let connections = 0;
  await page.routeWebSocket("**/v1/lesson-code-sessions/ws", ws => { connections++; screenServer(ws); });
  const runner = await interactiveRunner(page);
  await runner.getByLabel("실행할 Python 코드").fill("import turtle\nturtle.forward(50)\nturtle.done()");
  for (let run = 1; run <= 2; run++) {
    await runner.getByRole("button", { name: "실행", exact: true }).click();
    const canvas = runner.getByLabel("Python 실행 화면", { exact: true }).locator("canvas");
    await expect(canvas).toBeVisible();
    await expect.poll(() => canvas.evaluate(element => Array.from((element as HTMLCanvasElement).getContext("2d")!.getImageData(0, 0, 1, 1).data))).toEqual([30, 180, 80, 255]);
    await runner.getByRole("tab", { name: "콘솔", exact: true }).click();
    await runner.getByRole("tab", { name: "실행 화면", exact: true }).click();
    await expect(canvas).toBeVisible();
    expect(connections).toBe(run);
    await runner.getByRole("button", { name: "중지", exact: true }).click();
    const status = runner.getByRole("region", { name: "실행 결과", exact: true }).getByRole("status");
    await expect(status).toHaveText("실행을 중지했습니다.");
    await expect(status).toHaveAttribute("data-error", "false");
    await expect(canvas).toHaveCount(0);
  }
});

test("준비 요청 중 중지하면 즉시 다시 실행하고 늦은 응답을 무시한다", async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let requests = 0;
  await page.route("**/api/v1/lessons/*/code-sessions", async route => {
    if (++requests === 1) await pending;
    await route.fulfill({ json: { ticket: "a".repeat(43), websocketPath: "/v1/lesson-code-sessions/ws", expiresInSeconds: 60 } });
  });
  let connections = 0;
  await page.routeWebSocket("**/v1/lesson-code-sessions/ws", ws => { connections++; screenServer(ws); });
  const runner = await interactiveRunner(page);
  await runner.getByLabel("실행할 Python 코드").fill("import tkinter\nroot = tkinter.Tk()\nroot.mainloop()");
  await runner.getByRole("button", { name: "실행", exact: true }).click();
  await expect.poll(() => requests).toBe(1);
  await runner.getByRole("button", { name: "중지", exact: true }).click();
  const status = runner.getByRole("region", { name: "실행 결과", exact: true }).getByRole("status");
  await expect(status).toHaveText("실행을 중지했습니다.");
  await runner.getByRole("button", { name: "실행", exact: true }).click();
  await expect(status).toHaveText("실행 중");
  const lateResponse = page.waitForResponse(response => response.url().includes("/code-sessions"));
  release();
  await lateResponse;
  await expect(runner.getByLabel("Python 실행 화면", { exact: true }).locator("canvas")).toBeVisible();
  await runner.getByRole("button", { name: "중지", exact: true }).click();
  expect(connections).toBe(1);
});

test("서버 준비 뒤 그래픽 연결이 멈춰도 제한 시간과 복구 안내를 유지한다", async ({ page }) => {
  await page.route("**/api/v1/lessons/*/code-sessions", route => route.fulfill({ json: { ticket: "a".repeat(43), websocketPath: "/v1/lesson-code-sessions/ws", expiresInSeconds: 60 } }));
  await page.routeWebSocket("**/v1/lesson-code-sessions/ws", ws => ws.send('{"type":"ready","gui":true}'));
  const runner = await interactiveRunner(page);
  await runner.getByLabel("실행할 Python 코드").fill("import turtle\nturtle.done()");
  await page.clock.install();
  await runner.getByRole("button", { name: "실행", exact: true }).click();
  const status = runner.getByRole("region", { name: "실행 결과", exact: true }).getByRole("status");
  await expect(status).toHaveText("실행 화면에 연결하고 있습니다…");
  await page.clock.fastForward(40_001);
  await expect(status).toContainText("연결하지 못했습니다");
  await expect(runner.getByRole("tab", { name: "실행 화면", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(runner.getByRole("button", { name: "코드 수정" })).toBeVisible();
  await expect(runner.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
});

test("실행 준비 실패는 내부 응답 대신 복구 안내를 표시한다", async ({ page }) => {
  await page.route("**/api/v1/lessons/*/code-sessions", route => route.fulfill({ status: 503, json: { message: "internal host secret-runtime:5900 unavailable" } }));
  const runner = await interactiveRunner(page);
  await runner.getByLabel("실행할 Python 코드").fill("import turtle\nturtle.done()");
  await runner.getByRole("button", { name: "실행", exact: true }).click();
  const status = runner.getByRole("region", { name: "실행 결과", exact: true }).getByRole("status");
  await expect(status).toContainText("실행 환경을 준비하지 못했습니다");
  await expect(status).toHaveAttribute("data-error", "true");
  await expect(runner).not.toContainText("secret-runtime");
  await expect(runner.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
});
