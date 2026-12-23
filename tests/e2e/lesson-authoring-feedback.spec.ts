import { openExerciseSettings } from "./support/lesson-authoring";
import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installDocumentLesson } from "./support/lesson-document-fixture";

test("새 문제에서 곧바로 선택한 보기 입력의 초점을 유지한다", async ({ page }) => {
  await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openExerciseSettings(page);
  const pane = page.getByRole("complementary", { name: "문제와 실습 편집" });
  await pane.getByRole("button", { name: "문제 추가", exact: true }).click();
  // Move focus as soon as the new panel is mounted, before the next animation frame.
  await pane.getByRole("button", { name: "객관식 추가", exact: true }).evaluate(async button => {
    button.click();
    await Promise.resolve();
    const firstChoice = document.querySelector<HTMLInputElement>('[role="tabpanel"]:not([hidden]) input[aria-label="보기 1 내용"]');
    if (!firstChoice) throw new Error("새로 추가한 보기 입력을 찾을 수 없습니다.");
    firstChoice.focus();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  });
  const choice = pane.getByLabel("보기 1 내용", { exact: true });
  await expect(choice).toBeFocused();
  await page.keyboard.insertText("첫 번째 보기");
  await expect(choice).toHaveValue("첫 번째 보기");
  await expect(pane.getByLabel("문제 탭 이름")).toBeEmpty();
});

for (const width of [1280, 768, 390]) test(`${width}px 문제 추가와 기존 유형 변경을 구분하고 간결한 입력 이름을 사용한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  const mock = await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openExerciseSettings(page);
  const pane = page.getByRole("complementary", { name: "문제와 실습 편집" });
  const add = pane.getByRole("button", { name: "문제 추가", exact: true });
  await expect(pane.getByLabel("추가할 문제 유형")).toHaveCount(0);
  await expect(pane.getByLabel("문제 유형", { exact: true })).toHaveCount(1);
  await expect(pane.getByLabel("문제 탭 이름").locator("..")).toHaveText("탭 이름");
  await expect(pane.getByText(/비어 있어도 자동 저장|정답은 나중|· 선택/)).toHaveCount(0);
  await expect(page.getByText("변경사항이 모두 저장되었습니다")).toHaveCount(0);
  await add.focus(); await add.press("Enter");
  await expect(pane.getByRole("button", { name: "객관식 추가", exact: true })).toBeFocused();
  const options = pane.getByRole("group", { name: "새 문제와 실습 추가" });
  if (process.env.CAPTURE_LESSON_FEEDBACK) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `.impeccable/review/lesson-add-${width}.png`, fullPage: true });
  }
  for (const button of await options.getByRole("button").all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press("Escape"); await expect(add).toBeFocused(); await expect(options).toHaveCount(0);
  await expect(pane.getByRole("tab")).toHaveCount(3);
  await add.press("Enter"); await page.keyboard.press("Tab"); await page.keyboard.press("Enter");
  await expect(pane.getByRole("tab")).toHaveCount(4);
  await expect(pane.getByLabel("문제 유형", { exact: true })).toHaveValue("short");
  await expect(pane.getByLabel("문제 탭 이름")).toBeFocused();
  await expect(pane.getByLabel("문제 내용", { exact: true })).toBeEmpty();
  await pane.getByRole("tab", { name: "동작 찾기", exact: true }).click();
  await expect(pane.getByLabel("문제 유형", { exact: true })).toHaveValue("choice");
  await pane.getByLabel("문제 유형", { exact: true }).selectOption("short");
  await expect(pane.getByRole("region", { name: "문제 선택지" })).toHaveCount(0);
  await pane.getByLabel("반복 블록은 어떤 일을 할까요? 허용 정답", { exact: true }).fill("반복");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  const saved = page.getByText("챕터를 저장했습니다.", { exact: true });
  await expect(saved).toBeVisible();
  expect(mock.getLesson().units[0].contentBlocks.find((block: { id: string }) => block.id === "choice")).toMatchObject({ kind: "short", prompt: "반복 블록은 어떤 일을 할까요?", tabTitle: "동작 찾기" });
  expect(mock.getLesson().units[0].answerRules.find((rule: { blockId: string }) => rule.blockId === "choice").acceptedAnswers).toEqual(["반복"]);
  await page.getByRole("button", { name: "안내 닫기", exact: true }).click();
  if (process.env.CAPTURE_LESSON_FEEDBACK) {
    await page.evaluate(() => { document.querySelectorAll("*").forEach(el => { if (el.scrollTop) el.scrollTop = 0; }); window.scrollTo(0, 0); });
    await page.screenshot({ path: `.impeccable/review/lesson-feedback-${width}.png`, fullPage: true });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.reload(); await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openExerciseSettings(page);
  await expect(pane.getByLabel("문제 유형", { exact: true })).toHaveValue("short");
  await expect(pane.getByLabel("반복 블록은 어떤 일을 할까요? 허용 정답", { exact: true })).toHaveValue("반복");
});

test("저장 완료는 수동 저장 직후에만 보이고 자동 저장과 실패에는 표시하지 않는다", async ({ page }) => {
  const mock = await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  const notice = page.getByText("챕터를 저장했습니다.", { exact: true });
  const title = page.getByLabel("페이지 제목", { exact: true });
  const save = page.getByRole("button", { name: "저장", exact: true });
  const position = await save.boundingBox();
  await expect(notice).toHaveCount(0);
  await page.clock.install();
  await title.fill("자동 저장한 페이지"); await page.clock.fastForward(1700);
  await expect.poll(() => mock.getLesson().units[0].title).toBe("자동 저장한 페이지");
  await expect(save).toBeEnabled(); await expect(notice).toHaveCount(0);
  await save.click(); await expect(notice).toBeVisible();
  await page.mouse.move(0, 0); await page.clock.fastForward(4100); await expect(notice).toHaveCount(0);
  expect((await save.boundingBox())!.y).toBeCloseTo(position!.y, 0);
  await save.click(); await expect(notice).toBeVisible();
  await title.fill("계속 작성하는 페이지"); await expect(notice).toHaveCount(0);
  await page.route("**/api/v1/lessons/201/units/401", route => route.fulfill({ status: 503, json: { message: "연결을 확인해 주세요." } }));
  await save.click();
  await expect(page.getByText("작성 내용은 그대로 남아 있습니다.")).toBeVisible();
  await expect(notice).toHaveCount(0); await expect(title).toHaveValue("계속 작성하는 페이지");
});

test("이미지 설명은 선택 표시 없이 두고 실제 필수 파일만 별표로 표시한다", async ({ page }) => {
  await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openExerciseSettings(page);
  await page.getByRole("button", { name: "문제 이미지 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "자료 추가" });
  await expect(dialog.getByLabel("자료명", { exact: true })).not.toHaveAttribute("required");
  await expect(dialog.getByLabel("자료명", { exact: true }).locator("..")).toHaveText("자료명");
  await expect(dialog.getByLabel("파일 선택", { exact: true })).toHaveAttribute("required", "");
  await expect(dialog.getByLabel("파일 선택", { exact: true }).locator("..")).toContainText("파일 선택 *");
  await expect(dialog.getByRole("button", { name: "추가", exact: true })).toBeDisabled();
});

test("자동 저장 요청이 시작되는 순간 누른 저장도 완료를 알린다", async ({ page }) => {
  const mock = await installDocumentLesson(page);
  await page.addInitScript(() => {
    const request = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const response = request(input, init);
      if (init?.method === "PUT" && String(input).endsWith("/lessons/201/units/401")) {
        window.fetch = request;
        document.querySelector<HTMLButtonElement>("[data-save-on-request]")?.click();
      }
      return response;
    };
  });
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  const save = page.getByRole("button", { name: "저장", exact: true });
  await expect(save).toBeEnabled();
  await save.evaluate(button => button.setAttribute("data-save-on-request", ""));
  await page.getByLabel("페이지 제목", { exact: true }).fill("같은 순간에 저장한 페이지");
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  expect(mock.getLesson().units[0].title).toBe("같은 순간에 저장한 페이지");
});

test("해설을 저장하는 동안 저장 버튼과 페이지 자동 저장을 멈춘다", async ({ page }) => {
  const mock = await installDocumentLesson(page);
  const gate = Promise.withResolvers<void>();
  const writes: string[] = [];
  page.on("request", request => {
    if (request.method() === "PUT") writes.push(new URL(request.url()).pathname);
  });
  await page.route("**/studio/units/401/guide", async route => {
    if (route.request().method() !== "PUT") return route.fallback();
    await gate.promise;
    await route.fulfill({ json: route.request().postDataJSON() });
  });
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openExerciseSettings(page);
  await page.getByLabel("퀴즈 해설", { exact: true }).fill("같은 명령을 여러 번 실행합니다.");
  await page.clock.install();
  await page.getByLabel("페이지 제목", { exact: true }).fill("해설과 함께 저장");
  const save = page.getByRole("button", { name: "저장", exact: true });
  const started = page.waitForRequest(request => request.method() === "PUT" && request.url().endsWith("/401/guide"));
  await save.click();
  const guide = await started;
  await expect(save).toBeDisabled();
  await page.clock.fastForward(2000);
  expect(mock.getLesson().units[0].title).toBe("반복되는 동작");
  expect(writes).toEqual([new URL(guide.url()).pathname]);
  gate.resolve();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  expect(mock.getLesson().units[0].title).toBe("해설과 함께 저장");
});
