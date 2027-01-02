import { openExerciseSettings, openPaper, waitForLessonAutosave } from "./support/lesson-authoring";
import { readFileSync } from "node:fs";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

const pythonCode = '# 이름을 받아 인사해요.\ndef greet(name):\n    message = "안녕하세요!"\n    return message + name\n\nprint(greet("예시"))\n';
const plainCode = `긴 줄도 원문 그대로 읽습니다: ${"sample_".repeat(45)}\n<img src=x onerror=alert(1)>`;

for (const width of [1280, 768, 390]) test(`${width}px 본문 Python 예시의 색·들여쓰기·복사·긴 줄을 유지한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  const original = JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
  const unit = { ...original.units[0], contentBlocks: [
    { id: "intro", type: "paragraph", text: "함수를 정의하고 문자열을 반환하는 예시입니다." },
    { id: "sample", type: "code", purpose: "example", language: "python", code: pythonCode },
    { id: "after", type: "paragraph", text: "작성된 순서대로 다음 설명을 읽습니다." },
    { id: "plain", type: "code", purpose: "example", language: "text", code: plainCode },
    { id: "empty", type: "code", purpose: "example", language: "python", code: "" },
  ], gradingRules: null, completionType: "READING" };
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [{ ...original, units: [unit] }], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  await page.route("**/api/v1/lesson-code-runtimes", route => route.fulfill({ json: [{ version: "2026-09-01", language: "python", mode: "execution", available: true, interactive: true, failureCode: null, limits: {} }] }));
  await page.route("**/api/v1/lessons/*/code-sessions", route => {
    expect(route.request().postDataJSON()).toMatchObject({ unitId: 401, gui: false, screen: [1024, 768] });
    return route.fulfill({ json: { ticket: "a".repeat(43), websocketPath: "/v1/lesson-code-sessions/ws", expiresInSeconds: 60 } });
  });
  await page.routeWebSocket("**/v1/lesson-code-sessions/ws", ws => {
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
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "샘플학생01");
  const reader = page.getByRole("region", { name: "교안 설명", exact: true });
  const sample = reader.locator("pre").first();
  const code = sample.locator("code");
  await expect(code).toContainText("def greet(name):");
  // No practice editor is present to accidentally supply the sample's theme.
  await expect(page.locator(".cm-editor")).toHaveCount(0);
  const colors = await Promise.all(["def", '"안녕하세요!"', "# 이름을 받아 인사해요."].map(text => code.getByText(text, { exact: true }).evaluate(element => getComputedStyle(element).color)));
  expect(new Set(colors).size).toBe(3);
  const contrasts = await sample.evaluate(element => {
    const luminance = (color: string) => {
      const channels = color.match(/\d+/g)!.slice(0, 3).map(Number).map(value => {
        const channel = value / 255; return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    const background = luminance(getComputedStyle(element.parentElement!).backgroundColor);
    return [...element.querySelectorAll("code, span")].map(token => (luminance(getComputedStyle(token).color) + 0.05) / (background + 0.05));
  });
  expect(Math.min(...contrasts)).toBeGreaterThanOrEqual(4.5);
  expect(await code.textContent()).toBe(pythonCode);
  // Chromium selection omits the final, empty line in a pre; internal whitespace is exact.
  expect(await code.evaluate(element => {
    const range = document.createRange(); range.selectNodeContents(element);
    const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range);
    const text = selection?.toString(); selection?.removeAllRanges(); return text;
  })).toBe(pythonCode.replace(/\n$/, ""));
  await expect(sample).not.toHaveAttribute("contenteditable", "true");
  await expect(reader.getByRole("button", { name: "이 코드 실습", exact: true })).toHaveCount(0);
  const [intro, block, after] = await Promise.all([reader.getByText("함수를 정의하고 문자열을 반환하는 예시입니다.").boundingBox(), sample.boundingBox(), reader.getByText("작성된 순서대로 다음 설명을 읽습니다.").boundingBox()]);
  expect(intro!.y + intro!.height).toBeLessThanOrEqual(block!.y);
  expect(block!.y + block!.height).toBeLessThanOrEqual(after!.y);
  const plain = reader.getByLabel("Text 코드 예시", { exact: true });
  expect(await plain.textContent()).toBe(plainCode);
  await expect(plain.locator("span, img")).toHaveCount(0);
  expect(await plain.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
  await plain.focus(); await page.keyboard.press("ArrowRight");
  await expect.poll(() => plain.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(reader.getByLabel("Python 코드 예시").last()).toHaveText("");
  await sample.focus(); await expect(sample).toBeFocused();
  await page.evaluate(() => {
    (document.activeElement as HTMLElement)?.blur();
    document.querySelectorAll("*").forEach(element => { element.scrollTop = 0; element.scrollLeft = 0; }); window.scrollTo(0, 0);
  });
  await page.screenshot({ path: `.impeccable/review/code-sample-${width}.png`, animations: "disabled" });
  const example = reader.getByRole("group", { name: "예제 1 · Python" });
  await example.getByText("수정", { exact: true }).click();
  const editor = example.getByLabel("Python 코드 예시 수정");
  await editor.fill("name = input('이름: ')\nprint('안녕', name)");
  await example.getByRole("button", { name: "실행", exact: true }).click();
  const input = example.getByLabel("콘솔 입력", { exact: true });
  await input.fill("학생");
  await example.evaluate(el => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: `test-results/example-${width}.png` });
  await input.press("Enter");
  await expect(example.getByLabel("터미널")).toContainText("이름: 학생\n안녕 학생");
  await example.getByText("원본으로").click();
  await expect(example.getByRole("status")).toBeEmpty();
  await example.getByText("수정 끝내기").click();
  expect(await code.textContent()).toBe(pythonCode);
});

test("Markdown 미리보기와 저장 후 교안에도 언어별 예시 테마를 적용한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();

  await openExerciseSettings(page);
  await page.getByRole("button", { name: /^채점 테스트/ }).click();
  await page.getByRole("button", { name: "정답 확인 해제", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "Markdown 편집", exact: true }).click();
  const samples = [
    ["python", pythonCode.trimEnd()],
    ["javascript", 'const message = "hello";\nconsole.log(message);'],
    ["typescript", 'const count: number = 3;'],
    ["html", '<script>window.sampleExecuted = true</script>\n<p title="인사">Hello</p>'],
    ["css", 'p { color: red; margin: 12px; }'],
    ["text", 'print("일반 텍스트")'],
  ];
  await page.getByRole("textbox", { name: "교안 Markdown", exact: true }).fill(samples.map(([language, code]) => `\`\`\`${language} {#sample-${language}} example\n${code}\n\`\`\``).join("\n\n"));
  await page.getByRole("button", { name: "보기 화면", exact: true }).click();
    const preview = page.getByRole("region", { name: "교안 설명", exact: true });
  await expect(preview.locator("pre code")).toHaveCount(samples.length);
  for (const [index, [language, code]] of samples.entries()) {
    const block = preview.locator("pre code").nth(index);
    expect(await block.textContent()).toBe(code);
    if (language !== "text") await expect(block.locator("span").first()).toBeVisible();
    else await expect(block.locator("span")).toHaveCount(0);
  }
  await expect(preview.locator("script")).toHaveCount(0);
  expect(await page.evaluate(() => "sampleExecuted" in window)).toBe(false);
  await page.evaluate(() => { document.querySelectorAll("*").forEach(element => { element.scrollTop = 0; }); window.scrollTo(0, 0); });
  await page.screenshot({ path: ".impeccable/review/code-sample-preview.png", animations: "disabled" });
  await openPaper(page);
  await waitForLessonAutosave(page);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toBeVisible();
  await page.reload();
  const reader = page.getByRole("region", { name: "교안 설명", exact: true });
  await expect(reader.locator("pre code")).toHaveCount(samples.length);
  await expect(reader.locator("pre code").first().getByText("def", { exact: true })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "문제 풀이", exact: true }).getByRole("tab")).toHaveCount(2);
});
