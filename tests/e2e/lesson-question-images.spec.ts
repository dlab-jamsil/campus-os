import { addLessonQuestion, openExerciseSettings, openPaper } from "./support/lesson-authoring";
import { showReaderPane } from "./support/lesson-reader-pane";
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

async function scratchFixture(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas"); canvas.width = 600; canvas.height = 240;
    const ctx = canvas.getContext("2d")!; ctx.fillStyle = "#f8f8fc"; ctx.fillRect(0, 0, 600, 240);
    for (const [y, color, text] of [[24, "#b57600", "when flag clicked"], [84, "#4c68bf", "move 10 steps"], [144, "#7049b0", "say Hello! for 2 seconds"]] as const) {
      ctx.fillStyle = color; ctx.fillRect(28, y, 470, 52); ctx.fillStyle = "white"; ctx.font = "22px sans-serif"; ctx.fillText(text, 44, y + 34);
    }
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const file = { name: "scratch.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") };
  await page.route("**/api/v1/lesson-attachment-files/*/media", route => route.fulfill({ json: { url: null, contentType: "image/png" } }));
  await page.route("**/api/v1/lesson-attachment-files/*/content", route => route.fulfill({ contentType: "image/png", body: file.buffer }));
  return file;
}

for (const width of [1280, 768, 390]) test(`${width}px 문제·보기 이미지와 자유 글자 크기를 편집·저장·재조회한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  const file = await scratchFixture(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  const editor = page.getByRole("region", { name: "교안 본문 편집", exact: true });
  const body = editor.locator('article[data-type="paragraph"]').first();
  const input = body.getByRole("textbox", { name: "본문 내용", exact: true });
  await input.fill("스크래치 블록을 살펴봅시다.");
  await input.selectText();
  await body.getByLabel("본문 내용 글자 크기", { exact: true }).selectOption("custom");
  const custom = body.getByLabel("본문 내용 직접 글자 크기", { exact: true });
  await expect(custom).toBeFocused(); await custom.fill("73");
  await expect(body.getByRole("button", { name: "적용", exact: true })).toBeDisabled();
  await custom.fill("23");
  if (process.env.CAPTURE_QUESTION_IMAGES) await body.screenshot({ path: `.impeccable/review/font-custom-${width}.png` });
  await custom.press("Enter");
  await expect(input).toHaveValue("[size=23]스크래치 블록을 살펴봅시다.[/size]");
  await expect(body.locator('[style*="font-size"]')).toHaveCSS("font-size", "23px");
  await input.press("ControlOrMeta+z"); await expect(input).toHaveValue("스크래치 블록을 살펴봅시다.");
  await input.press("ControlOrMeta+Shift+z"); await expect(input).toHaveValue(/\[size=23\]/);
  await input.evaluate((element: HTMLTextAreaElement) => { const start = element.value.indexOf("블록"); element.setSelectionRange(start, start + 2); });
  await body.getByLabel("본문 내용 글자 크기", { exact: true }).selectOption("default");
  await expect(input).toHaveValue("[size=23]스크래치 [/size]블록[size=23]을 살펴봅시다.[/size]");
  await expect(body.locator('[style*="font-size"]')).toHaveCount(2);
  await input.press("ControlOrMeta+z"); await expect(input).toHaveValue("[size=23]스크래치 블록을 살펴봅시다.[/size]");
  if (process.env.CAPTURE_QUESTION_IMAGES) await body.screenshot({ path: `.impeccable/review/font-size-${width}.png` });
  await addLessonQuestion(page);
  const question = page.getByRole("complementary", { name: "문제와 실습 편집" });
  await question.getByRole("button", { name: "문제 이미지 추가", exact: true }).click();
  let dialog = page.getByRole("dialog", { name: "자료 추가" });
  await expect(dialog.getByLabel("공개 범위")).toBeDisabled();
  await dialog.getByLabel("파일 선택").setInputFiles(file);
  await dialog.getByRole("button", { name: "추가", exact: true }).click(); await expect(dialog).toHaveCount(0);
  const prompt = question.getByRole("region", { name: "문제 이미지", exact: true });
  await expect(prompt.locator("img")).toBeVisible();
  const slider = prompt.getByRole("slider", { name: "이미지 크기", exact: true });
  await expect(slider).toBeVisible();
  await slider.press("Home"); await slider.press("ArrowRight"); await expect(slider).toHaveValue("21");
  await slider.press("End");
  await question.getByRole("button", { name: "보기 1 이미지 추가", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "자료 추가" });
  await dialog.getByLabel("파일 선택").setInputFiles({ ...file, name: "answer.png" });
  await dialog.getByRole("button", { name: "추가", exact: true }).click(); await expect(dialog).toHaveCount(0);
  await expect(question.getByRole("region", { name: "보기 1 이미지" }).getByRole("button", { name: "보기 1 이미지 교체" })).toBeVisible();
  await question.getByLabel("보기 2 이미지 기존 파일 선택").selectOption({ label: "scratch.png" });
  await question.getByRole("button", { name: "보기 1 아래로 이동", exact: true }).click();
  await expect(question.getByLabel("보기 1 내용", { exact: true })).toHaveValue("선택지 2");
  await expect(question.getByLabel("보기 2 내용", { exact: true })).toHaveValue("선택지 1");
  await question.getByRole("button", { name: "보기 추가", exact: true }).click();
  await question.getByRole("button", { name: "보기 3 삭제", exact: true }).click();
  await expect(question.getByLabel("문제 내용", { exact: true })).toBeEmpty();
  await expect(question.locator("img")).toHaveCount(3);
  if (process.env.CAPTURE_QUESTION_IMAGES) {
    const toast = page.getByRole("button", { name: "안내 닫기", exact: true }); if (await toast.count()) await toast.click();
    await question.getByLabel("문제 내용", { exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `.impeccable/review/question-editor-${width}.png` });
    await question.getByLabel("보기 1 내용", { exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `.impeccable/review/question-choice-${width}.png` });
  }
  await openPaper(page);
  await page.getByRole("tab", { name: "Markdown 편집", exact: true }).click();
  const markdown = page.getByRole("textbox", { name: "교안 Markdown", exact: true });
  await expect(markdown).not.toHaveValue(/"promptImage":|"choiceImages":/);
  await markdown.fill((await markdown.inputValue()) + "\n");
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await openExerciseSettings(page);
  await expect(question.locator("img")).toHaveCount(3);

  await page.getByRole("radio", { name:"2번을 정답으로" }).check();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toBeVisible();
  const unit = (mock.getLessonMutations().at(-1)!.units as { contentBlocks: Record<string, unknown>[]; answerRules: unknown[] }[])[0];
  const saved = unit.contentBlocks.find(block => block.type === "question")!;
  expect(saved).toMatchObject({ prompt: "", choices: ["선택지 2", "선택지 1"], promptImage: { alt: "" } });
  expect((saved.choiceImages as { uploadId: string }[])[0].uploadId).toBe((saved.promptImage as { uploadId: string }).uploadId);
  expect(unit.answerRules).toMatchObject([{ acceptedAnswers: ["선택지 1"] }]);
  await page.reload();
  const reader = page.getByRole("complementary", { name: "문제 풀이", exact: true });
  await expect(page.getByRole("region", { name: "교안 설명", exact: true }).locator('[style*="font-size"]')).toHaveCSS("font-size", "23px");
  await showReaderPane(page);
  await reader.getByRole("tab", { name: /^문제 / }).click();
  await expect(reader.getByRole("region", { name: "객관식 문제", exact: true }).locator("img")).toHaveCount(3);
  await expect(reader.locator("img")).toHaveCount(3);
  await expect(reader.getByRole("slider")).toHaveCount(0);
  const images = reader.locator("img");
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBeTruthy();
    const box = await image.boundingBox(); expect(box!.width / box!.height).toBeCloseTo(2.5, 2);
  }
  if (process.env.CAPTURE_QUESTION_IMAGES) {
    await reader.getByRole("region", { name: "객관식 문제", exact: true }).locator("legend").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `.impeccable/review/question-reader-${width}.png` });
    await reader.getByRole("radio", { name: "선택지 1", exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `.impeccable/review/question-reader-choice-${width}.png` });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test("문제 이미지 업로드에서 영상은 거부하고 취소 시 작성 내용을 보존한다", async ({ page }) => {
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await addLessonQuestion(page);
  await page.getByLabel("문제 내용", { exact: true }).fill("입력 내용 유지");
  await page.getByRole("button", { name: "문제 이미지 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "자료 추가" });
  await dialog.getByLabel("파일 선택").setInputFiles({ name: "clip.mp4", mimeType: "video/mp4", buffer: Buffer.from("video") });
  await dialog.getByRole("button", { name: "추가", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("이미지 파일을 선택");
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await expect(page.getByLabel("문제 내용", { exact: true })).toHaveValue("입력 내용 유지");
});

test("학생은 보기 이미지를 선택해 기존 문자열 답안을 제출한다", async ({ page }) => {
  await scratchFixture(page);
  const lesson = JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
  const image = { uploadId: "701", alt: "스크래치 캡처", widthPercent: 60 };
  lesson.units = [{ ...lesson.units[0], contentBlocks: [{ id: "q-image", type: "question", kind: "choice", prompt: "동작을 고르세요", choices: ["이동", "말하기"], required: true, promptImage: image, choiceImages: [image, null] }], attachments: [{ id: 701, type: "FILE", name: "스크래치", url: "/api/v1/lesson-attachment-files/701/content", sequence: 1, visibility: "STUDENT", originalFileName: "scratch.png", contentType: "image/png", sizeBytes: 100, uploadId: 701 }] }];
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [lesson], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  let submitted: Record<string, unknown> | undefined;
  await page.route("**/api/v1/lessons/201/units/401/answers", async route => {
    submitted = route.request().postDataJSON();
    await route.fulfill({ json: { id: 777, lessonId: 201, unitId: 401, studentId: 7, blockId: "q-image", kind: "choice", answer: "이동", status: "CORRECT", feedback: "", version: 0, submittedAt: "2026-10-14T01:00:00Z", reviewedAt: null } });
  });
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "샘플학생01");
  const question = page.getByRole("region", { name: "객관식 문제", exact: true });
  await expect(question.locator("img")).toHaveCount(2); await expect(question.getByRole("slider")).toHaveCount(0);
  await expect(question.getByRole("radio", { name: "이동", exact: true })).toHaveAccessibleDescription("스크래치 캡처");
  await question.getByRole("radio", { name: "이동", exact: true }).check();
  await question.getByRole("button", { name: "채점하기", exact: true }).click();
  await expect.poll(() => submitted?.answer).toBe("이동");
  expect(submitted?.blockId).toBe("q-image");
});
