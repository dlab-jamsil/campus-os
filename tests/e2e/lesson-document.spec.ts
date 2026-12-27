import { openExerciseSettings } from "./support/lesson-authoring";
import { showReaderPane } from "./support/lesson-reader-pane";
import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installDocumentLesson } from "./support/lesson-document-fixture";

test("문서에서 글자 크기·정렬·표·구분선과 빈 문제를 함께 저장한다", async ({ page }) => {
  const mock = await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  const document = page.getByRole("textbox", { name: "교안 문서", exact: true });
  await expect(document).toBeVisible();
  // 정렬·수평선은 ⋯(서식 더 보기) 뒤에 접혀 있습니다.
  await page.getByRole("button", { name: "서식 더 보기", exact: true }).click();
  // DOM 선택만 바꾸는 selectText는 편집기가 selectionchange를 처리하기 전에 다음 입력으로 넘어갈 수 있다.
  // 세 번 클릭은 편집기가 직접 문단 전체를 선택하므로 서식이 항상 선택한 글자에 적용된다.
  const paragraph = document.locator("p").first(); await paragraph.click({ clickCount: 3 });
  await expect.poll(() => paragraph.evaluate(element => getSelection()?.toString().trim() === element.textContent?.trim())).toBe(true);
  await page.getByRole("spinbutton", { name: "글자 크기", exact: true }).fill("23");
  await page.getByRole("button", { name: "글자 크기 적용", exact: true }).click();
  await page.getByRole("button", { name: "가운데 정렬", exact: true }).click();
  await expect(paragraph).toHaveCSS("text-align", "center");
  await expect(paragraph.locator('[style*="font-size"]').first()).toHaveCSS("font-size", "23px");
  await document.press("ArrowRight");
  await expect.poll(() => paragraph.evaluate(element => {
    const selection = getSelection();
    if (!selection?.isCollapsed || !selection.rangeCount || !element.contains(selection.anchorNode)) return false;
    const remaining = selection.getRangeAt(0).cloneRange();
    remaining.setEnd(element, element.childNodes.length);
    return remaining.toString() === "";
  })).toBe(true);
  await document.press("Enter");
  await page.getByRole("button", { name: "수평선", exact: true }).click();
  await page.getByRole("button", { name: "표 넣기", exact: true }).click();
  await document.locator("th").first().click(); await page.keyboard.insertText("반복 횟수");
  await page.getByRole("button", { name: "행 추가", exact: true }).click();
  await page.getByRole("button", { name: "가운데 정렬", exact: true }).click();

  await openExerciseSettings(page);
  const problems = page.getByRole("complementary", { name: "문제와 실습 편집" });
  await problems.getByRole("button", { name: "문제 추가", exact: true }).click();
  await page.getByRole("button", { name: "객관식 추가", exact: true }).click();
  await expect(problems.getByRole("textbox", { name: "문제 내용", exact: true })).toBeEmpty();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  const blocks = mock.getLesson().units[0].contentBlocks;
  expect(blocks.find((b: { id: string }) => b.id === "body")).toMatchObject({ align: "center", text: expect.stringContaining("[size=23]") });
  expect(blocks.find((b: { id: string }) => b.id === "intro")).toEqual({ id: "intro", type: "heading", level: 2, text: "고양이를 움직여 볼까요?" });
  expect(blocks.find((b: { type: string }) => b.type === "table")).toMatchObject({ align: "center", rows: expect.arrayContaining([expect.arrayContaining(["반복 횟수"])]) });
  expect(blocks.some((b: { type: string }) => b.type === "divider")).toBeTruthy();
  await page.reload(); await expect(page.getByRole("region", { name: "교안 설명" }).getByRole("table")).toBeVisible();
});

test("선택을 끝으로 접은 직후 Enter를 눌러도 기존 본문을 보존한다", async ({ page }) => {
  await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "교안 문서", exact: true });
  await page.getByRole("button", { name: "서식 더 보기", exact: true }).click();
  const paragraph = editor.locator('p[data-id="body"]');
  const original = await paragraph.innerText();
  // 편집기가 직접 처리하는 세 번 클릭으로 선택해야 도구 막대 명령이 같은 선택을 읽는다.
  const selectParagraph = async () => {
    await paragraph.click({ clickCount: 3 });
    await expect.poll(() => paragraph.evaluate(element => getSelection()?.toString().trim() === element.textContent?.trim())).toBe(true);
  };
  await selectParagraph();
  await page.getByRole("button", { name: "가운데 정렬", exact: true }).click();
  await expect(paragraph).toHaveCSS("text-align", "center");
  // Deliver Enter before Chromium dispatches selectionchange for the collapsed caret.
  await editor.evaluate(element => {
    const selection = getSelection()!;
    if (selection.isCollapsed) throw new Error("본문 선택을 준비하지 못했습니다");
    selection.collapseToEnd();
    element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true, cancelable: true }));
  });
  await expect(paragraph).toHaveText(original);
  await expect(paragraph.locator("xpath=following-sibling::*[1]")).toHaveJSProperty("tagName", "P");
  await selectParagraph();
  await page.getByRole("button", { name: "왼쪽 정렬", exact: true }).click();
  await expect(paragraph).toHaveCSS("text-align", "left");
  await editor.press("Enter");
  await expect(editor).not.toContainText(original);
});

test("이미지 자르기는 원본 파일을 보존하고 저장·재조회에서 유지된다", async ({ page }) => {
  const mock = await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await page.getByRole("button", { name: "이미지 자르기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "이미지 자르기" });
  await dialog.getByRole("slider").first().fill("70");
  await dialog.getByRole("button", { name: "자르기 적용", exact: true }).click();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  expect(mock.getLesson().units[0].contentBlocks.find((b: { type: string }) => b.type === "media")).toMatchObject({ uploadId: "701", widthPercent: 80, crop: { width: 70 } });
  await page.reload(); await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await page.getByRole("button", { name: "이미지 자르기", exact: true }).click();
  await expect(dialog.getByRole("slider").first()).toHaveValue("70");
  if (process.env.CAPTURE_LESSON_DOCUMENT) { await page.setViewportSize({ width: 390, height: 844 }); await page.screenshot({ path: ".impeccable/review/document-crop-390.png" }); }
});

test("오른쪽 문제 탭을 키보드로 바꿔도 답과 코드를 보존하고 미풀이 페이지를 이동한다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 }); await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  const pane = page.getByRole("complementary", { name: "문제 풀이" });
  const body = page.getByRole("region", { name: "교안 설명" });
  expect((await pane.boundingBox())!.x).toBeGreaterThan((await body.boundingBox())!.x);
  await expect(body.getByRole("region", { name: "객관식 문제" })).toHaveCount(0);
  await pane.getByRole("radio", { name: "계속 반복하기" }).check();
  await pane.getByRole("tab", { name: "동작 찾기" }).focus(); await page.keyboard.press("ArrowRight");
  await expect(pane.getByRole("tab", { name: "직접 계산" })).toBeFocused();
  await pane.getByRole("textbox", { name: "답안" }).fill("20");
  await pane.getByRole("tab", { name: "코딩 도전" }).click();
  await pane.getByLabel("실행할 JavaScript 코드").fill("console.log('남겨둘 코드');");
  await pane.getByRole("tab", { name: "동작 찾기" }).click(); await expect(pane.getByRole("radio", { name: "계속 반복하기" })).toBeChecked();
  await pane.getByRole("tab", { name: "직접 계산" }).click(); await expect(pane.getByRole("textbox", { name: "답안" })).toHaveValue("20");
  await pane.getByRole("tab", { name: "코딩 도전" }).click(); await expect(pane.getByLabel("실행할 JavaScript 코드")).toHaveText("console.log('남겨둘 코드');");
  await page.getByRole("button", { name: "다음 페이지", exact: true }).click(); await expect(page).toHaveURL(/page=402/);
});

for (const width of [1280, 768, 390]) test(`${width}px 문서·문제 탭과 PDF 출력에 가로 넘침이 없다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 }); await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "교안 문서" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  const controls = page.getByRole("combobox", { name: "페이지 선택", exact: true }).or(page.getByRole("tab", { name: /^(문서 편집|Markdown 편집)$/ })).or(page.getByRole("button", { name: /^(보기 화면|PDF 저장|저장)$/ }));
  expect(await controls.count()).toBeGreaterThanOrEqual(6);
  for (const control of await controls.all()) expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(width === 390 ? 44 : 40);
  if (process.env.CAPTURE_LESSON_DOCUMENT) {
    await page.screenshot({ path: `.impeccable/review/document-editor-${width}.png`, fullPage: true });
    await page.getByRole("textbox", { name: "교안 문서" }).locator("p").first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `.impeccable/review/document-editor-body-${width}.png` });
  }
  await page.getByRole("button", { name: "보기 화면", exact: true }).click();
  await showReaderPane(page);
  await expect(page.getByRole("complementary", { name: "문제 풀이" })).toBeVisible();
  if (process.env.CAPTURE_LESSON_DOCUMENT) {
    await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll("*").forEach(element => { if (element.scrollTop) element.scrollTop = 0; }); });
    await page.screenshot({ path: `.impeccable/review/document-reader-${width}.png`, fullPage: true });
  }
  await page.getByRole("button", { name: "PDF 저장", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "교안 PDF 저장" });
  await expect(dialog.getByText("교사용 · 정답 포함", { exact: true })).toHaveCount(0);
  await dialog.getByRole("checkbox", { name: "정답과 코드 채점 기준 포함" }).check();
  await expect(dialog.getByText("교사용 · 정답 포함", { exact: true })).toBeVisible();
  await expect(dialog.getByLabel("PDF 미리보기")).toContainText("20");
  await dialog.getByRole("checkbox", { name: "정답과 코드 채점 기준 포함" }).uncheck();
  await page.evaluate(() => { window.print = () => { document.body.dataset.printReady = "true"; }; });
  await dialog.getByRole("button", { name: "인쇄 · PDF로 저장" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-print-ready", "true");
  if (process.env.CAPTURE_LESSON_DOCUMENT && width === 1280) {
    await page.pdf({ path: `.impeccable/review/lesson-sample.pdf`, printBackground: true, preferCSSPageSize: true });
    await dialog.getByRole("checkbox", { name: "정답과 코드 채점 기준 포함" }).check();
    await page.pdf({ path: `.impeccable/review/lesson-sample-answers.pdf`, printBackground: true, preferCSSPageSize: true });
  }
});

test("미완성 문제가 있어도 준비된 채점 문제를 모두 맞힌 때만 축하한다", async ({ page }) => {
  const mock = await installDocumentLesson(page);
  mock.getLesson().units[0].contentBlocks.push({ id: "unfinished", type: "question", kind: "short", prompt: "정답을 준비 중인 문제", choices: [], required: false, tabTitle: "준비 중" });
  let answers: Record<string, unknown>[] = [];
  await page.route("**/api/v1/lessons/201/progress", route => route.fulfill({ json: { lessonId: 201, units: [401, 402].map((id, index) => ({ unitId: id, sequence: index + 1, attemptCount: answers.length, completedAt: null, canProceed: true, completionType: index === 0 ? "QUESTIONS" : "READING", submissionBlockIds: [], readyQuestionBlockIds: index === 0 ? ["choice", "short"] : [], finalResult: null, answers: index === 0 ? answers : [], visitedAt: null })) } }));
  await page.route("**/api/v1/lessons/201/units/401/answers", route => {
    const input = route.request().postDataJSON();
    const answer = { id: answers.length + 1, lessonId: 201, unitId: 401, studentId: 4, blockId: input.blockId, kind: input.blockId === "choice" ? "choice" : "short", answer: input.answer, status: ["계속 반복하기", "20"].includes(input.answer) ? "CORRECT" : "INCORRECT", feedback: "", version: 0, submittedAt: "2026-10-15T03:00:00Z", reviewedAt: null };
    answers = [...answers.filter(item => item.blockId !== answer.blockId), answer]; return route.fulfill({ json: answer });
  });
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "샘플학생01");
  const pane = page.getByRole("complementary", { name: "문제 풀이" });
  await pane.getByRole("radio", { name: "계속 반복하기" }).check(); await pane.getByRole("button", { name: "채점하기" }).click();
  await expect(pane.getByRole("status").filter({ hasText: "정답" })).toBeVisible();
  await expect(page.getByRole("status", { name: "이 페이지의 실습을 통과했어요!" })).toHaveCount(0);
  await pane.getByRole("tab", { name: "직접 계산" }).click(); await pane.getByRole("textbox", { name: "답안" }).fill("19"); await pane.getByRole("button", { name: "채점하기" }).click();
  await expect(pane.getByRole("status").filter({ hasText: "다시 풀기" })).toBeVisible();
  await expect(page.getByRole("status", { name: "이 페이지의 실습을 통과했어요!" })).toHaveCount(0);
  await pane.getByRole("textbox", { name: "답안" }).fill("20"); await pane.getByRole("button", { name: "채점하기" }).click();
  const celebration = page.getByRole("status", { name: "이 페이지의 실습을 통과했어요!" });
  await expect(celebration).toBeVisible();
  await expect(celebration.getByText(/문제를 모두 해결했어요\./)).toBeVisible();
  await expect(celebration.getByRole("button")).toHaveCount(0);
  await expect(celebration).toHaveCSS("pointer-events", "none");
  await expect(celebration.locator("img")).toHaveCount(0);
  if (process.env.CAPTURE_LESSON_DOCUMENT) { await page.setViewportSize({ width: 390, height: 844 }); await page.screenshot({ path: ".impeccable/review/document-celebration-390.png", animations: "disabled" }); }
  await expect(celebration).toHaveCount(0, { timeout: 2500 });
  await page.getByRole("tab", { name: "준비 중", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "선생님이 준비 중인 문제예요. 다른 문제를 풀어 보세요." })).toBeVisible();
  await expect(page.getByRole("button", { name: "채점하기", exact: true })).toBeDisabled();
  if (process.env.CAPTURE_LESSON_DOCUMENT) {
    const pane = page.getByRole("complementary", { name: "문제 풀이" });
    await pane.scrollIntoViewIfNeeded();
    await pane.screenshot({ path: ".impeccable/review/document-ready-390.png", animations: "disabled" });
  }
  await page.getByRole("button", { name: "다음 페이지", exact: true }).click(); await expect(page).toHaveURL(/page=402/);
});

test("이미지를 지웠다가 실행 취소하면 연결 파일도 복원한다", async ({ page }) => {
  const mock = await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await page.getByRole("button", { name: "이미지 삭제", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "이미지를 삭제할까요?" })).not.toContainText("학습 기록");
  await page.getByRole("dialog", { name: "이미지를 삭제할까요?" }).getByRole("button", { name: "이미지 삭제", exact: true }).click();
  await page.getByRole("button", { name: "저장", exact: true }).click(); await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  expect(mock.getLesson().units[0].attachments).toHaveLength(0);
  await page.getByRole("button", { name: "실행 취소", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "교안 문서" }).getByRole("img")).toBeVisible();
  await page.getByRole("button", { name: "저장", exact: true }).click(); await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  expect(mock.getLesson().units[0].attachments).toEqual([expect.objectContaining({ uploadId: 701 })]);
});

test("편집기를 열기만 하면 본문 순서·내용을 다시 저장하지 않는다", async ({ page }) => {
  const mock = await installDocumentLesson(page); const original = JSON.stringify(mock.getLesson());
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "교안 문서" })).toBeVisible();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  expect(JSON.stringify(mock.getLesson())).toBe(original);
});


test("문서 커서에 설명 없이 이미지를 넣고 저장한 위치를 다시 연다", async ({ page }) => {
  const mock = await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "교안 문서" });
  const paragraph = editor.locator("p").first();
  // selectText는 DOM 선택만 바꿔 편집기가 반영하기 전에 ArrowRight가 처리될 수 있다.
  // 편집기가 직접 처리하는 세 번 클릭으로 문단을 선택한 뒤 키보드로 끝에 커서를 둔다.
  await paragraph.click({ clickCount: 3 });
  await expect.poll(() => paragraph.evaluate(element => getSelection()?.toString().trim() === element.textContent?.trim())).toBe(true);
  await editor.press("ArrowRight");
  await expect(editor).toBeFocused();
  await expect(page.getByRole("combobox", { name: "문단 형식" })).toHaveValue("p");
  await expect.poll(() => paragraph.evaluate(element => {
    const selection = window.getSelection();
    if (!selection?.isCollapsed || !selection.anchorNode || !element.contains(selection.anchorNode)) return false;
    const before = window.document.createRange(); before.selectNodeContents(element); before.setEnd(selection.anchorNode, selection.anchorOffset);
    return before.toString() === element.textContent;
  })).toBeTruthy();
  await page.getByRole("button", { name: "사진", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "자료 추가" });
  const data = await page.evaluate(() => { const canvas = document.createElement("canvas"); canvas.width = 20; canvas.height = 10; return canvas.toDataURL().split(",")[1]; });
  await dialog.getByLabel("파일 선택").setInputFiles({ name: "capture.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") });
  await dialog.getByRole("button", { name: "추가", exact: true }).click(); await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "저장", exact: true }).click(); await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  const blocks = mock.getLesson().units[0].contentBlocks;
  const inserted = blocks.findIndex((b: { type: string; uploadId?: string }) => b.type === "media" && b.uploadId !== "701");
  expect(inserted).toBeGreaterThan(blocks.findIndex((b: { id: string }) => b.id === "body"));
  expect(inserted).toBeLessThan(blocks.findIndex((b: { id: string }) => b.id === "photo"));
  expect(blocks[inserted].alt).toBe("");
  expect(mock.getLesson().units[0].attachments).toHaveLength(2);
  await page.reload(); await expect(page.getByRole("region", { name: "교안 설명" }).locator("img")).toHaveCount(2);
});


test("채점 가능한 문제가 없으면 준비 중 안내를 하고 축하하지 않는다", async ({ page }) => {
  await installDocumentLesson(page);
  await page.route("**/api/v1/lessons/201/progress", route => route.fulfill({ json: { lessonId: 201, units: [{ unitId: 401, sequence: 1, attemptCount: 0, completedAt: null, canProceed: true, completionType: "READING", submissionBlockIds: [], readyQuestionBlockIds: [], finalResult: null, answers: [], visitedAt: null }] } }));
  let submissions = 0;
  await page.route("**/api/v1/lessons/201/units/401/answers", route => { submissions++; return route.abort(); });
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "샘플학생01");
  const paper = page.getByRole("region", { name: "교안 설명", exact: true });
  await paper.locator("img").first().evaluate((image: HTMLImageElement) => image.decode());
  await paper.press("End");
  await expect(page.getByRole("status").filter({ hasText: "선생님이 준비 중인 문제예요. 다른 문제를 풀어 보세요." })).toBeVisible();
  await expect(page.getByRole("button", { name: "채점하기", exact: true })).toBeDisabled();
  await expect(page.getByRole("status", { name: "이 페이지의 실습을 통과했어요!" })).toHaveCount(0);
  expect(submissions).toBe(0);
});
