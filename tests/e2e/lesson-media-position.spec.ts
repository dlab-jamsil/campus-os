import { openPaper, waitForLessonAutosave } from "./support/lesson-authoring";
import { showReaderPane } from "./support/lesson-reader-pane";
import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

async function mediaFixture(page: Page) {
  const encoded = await page.evaluate(() => {
    const canvas = document.createElement("canvas"); canvas.width = 640; canvas.height = 200;
    const context = canvas.getContext("2d")!; context.fillStyle = "#e4f5eb"; context.fillRect(0, 0, 640, 200);
    context.fillStyle = "#177046"; context.font = "28px sans-serif"; context.fillText("input → process → output", 70, 110);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const buffer = Buffer.from(encoded, "base64");
  await page.route("**/api/v1/lesson-attachment-files/*/media", route => route.fulfill({ json: { url: null, contentType: "image/png" } }));
  await page.route("**/api/v1/lesson-attachment-files/*/content", route => route.fulfill({ contentType: "image/png", body: buffer }));
  return { name: "flow.png", mimeType: "image/png", buffer };
}

async function loaded(image: Locator) {
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth)).toBe(640);
}

async function ordered(before: Locator, image: Locator, after: Locator) {
  await loaded(image);
  const [first, middle, last] = await Promise.all([before.boundingBox(), image.boundingBox(), after.boundingBox()]);
  expect(first!.y + first!.height).toBeLessThanOrEqual(middle!.y);
  expect(middle!.y + middle!.height).toBeLessThanOrEqual(last!.y);
}

for (const width of [1280, 768, 390]) {
  test(`${width}px 편집한 코드 사이 이미지 위치가 저장·보기 화면에서도 유지된다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
    const file = await mediaFixture(page);
    await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
    await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
    const editor = page.getByRole("region", { name: "교안 본문 편집" });
    await editor.getByRole("button", { name: "2번 블록 뒤에 추가", exact: true }).click();
    await editor.getByRole("group", { name: "2번째 위치에 추가할 블록" }).getByRole("button", { name: "코드 예시", exact: true }).click();
    await editor.getByLabel("예제 코드", { exact: true }).fill("class Student:\n    pass");
    await editor.getByRole("button", { name: "3번 블록 뒤에 추가", exact: true }).click();
    await editor.getByRole("group", { name: "3번째 위치에 추가할 블록" }).getByRole("button", { name: "이미지와 동영상", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "자료 추가" });
    await dialog.getByLabel("자료명").fill("입력과 출력 흐름"); await dialog.getByLabel("파일 선택").setInputFiles(file);
    await waitForLessonAutosave(page);
    await dialog.getByRole("button", { name: "추가", exact: true }).click(); await expect(dialog).toHaveCount(0);
    const image = editor.getByRole("img", { name: "입력과 출력 흐름" });
    await ordered(editor.locator("article").nth(2), image, editor.locator("article").nth(4));
    await image.scrollIntoViewIfNeeded(); await page.screenshot({ path: `.impeccable/review/media-editor-${width}.png` });
    await editor.getByRole("button", { name: "4번 블록 위로 이동" }).click();
    await expect(editor.locator("article").nth(2).getByRole("img", { name: "입력과 출력 흐름" })).toBeVisible();
    await editor.getByRole("button", { name: "3번 블록 아래로 이동" }).click();
    await waitForLessonAutosave(page);
    await page.getByRole("button", { name: "저장", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toBeVisible();
    await page.reload();
    const reader = page.getByRole("region", { name: "교안 설명", exact: true });
    await ordered(reader.getByText("class는 객체를 만들기 위한 설계도입니다.", { exact: true }), reader.getByRole("img", { name: "입력과 출력 흐름" }), reader.getByText("<class '__main__.Student'>", { exact: true }));
    await reader.getByRole("img").scrollIntoViewIfNeeded(); await page.screenshot({ path: `.impeccable/review/media-reader-${width}.png` });
    await showReaderPane(page);
    await page.getByRole("tab", { name: "코딩 1", exact: true }).focus();
    await expect(page.getByRole("tab", { name: "코딩 1", exact: true })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  });

  test(`${width}px Markdown 커서 위치에 업로드하고 원문·채점 연결을 보존한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { lessonUploadFailureOnce: width === 1280 });
    const file = await mediaFixture(page);
    await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
    await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
    await page.getByRole("tab", { name: "Markdown 편집", exact: true }).click();
    const markdown = page.getByRole("textbox", { name: "교안 Markdown", exact: true });
    const source = '앞 설명\n\n```python {#sample-1} example\nprint(1)\n```\n\n뒤 설명\n\n```python {#sample-2} example\nprint(2)\n```';
    await markdown.fill(source);
    const cursor = source.indexOf("print(1)");
    await markdown.evaluate((element: HTMLTextAreaElement, offset) => { element.focus(); element.setSelectionRange(offset, offset); }, cursor);
    const add = page.getByRole("button", { name: "이미지와 동영상 추가", exact: true });
    await add.click();
    const dialog = page.getByRole("dialog", { name: "자료 추가" });
    await dialog.getByRole("button", { name: "취소", exact: true }).click();
    await expect(markdown).toHaveValue(source); await expect(markdown).toBeFocused();
    expect(await markdown.evaluate((element: HTMLTextAreaElement) => element.selectionEnd)).toBe(cursor);
    await add.click(); await dialog.getByLabel("자료명").fill("입력과 출력 흐름"); await dialog.getByLabel("파일 선택").setInputFiles(file);
    await waitForLessonAutosave(page);
    await dialog.getByRole("button", { name: "추가", exact: true }).click();
    if (width === 1280) {
      await expect(dialog.getByRole("alert")).toBeVisible(); await expect(markdown).toHaveValue(source);
      expect(mock.getLessonUploadRequests().some(item => item.method === "COMPLETE")).toBe(false);
      await dialog.getByRole("button", { name: "다시 시도", exact: true }).click();
    }
    await expect(dialog).toHaveCount(0);
    await expect(markdown).toBeFocused();
    const draft = await markdown.inputValue();
    expect(draft.replace(/\n\n!\[입력과 출력 흐름\]\(attachment:\d+\)/, "")).toBe(source);
    await page.getByRole("button", { name: "보기 화면", exact: true }).click();
    const preview = page.getByRole("region", { name: "교안 설명", exact: true });
    await ordered(preview.locator("pre").first(), preview.getByRole("img"), preview.getByText("뒤 설명", { exact: true }));
    await openPaper(page);
    await add.scrollIntoViewIfNeeded(); await page.screenshot({ path: `.impeccable/review/media-markdown-${width}.png` });
    await waitForLessonAutosave(page);
    await page.getByRole("button", { name: "저장", exact: true }).click(); await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toBeVisible();
    const unit = (mock.getLessonMutations().at(-1)!.units as { contentBlocks: { type: string }[]; gradingRules: { blockId: string }[] }[])[0];
    expect(unit.contentBlocks.map(block => block.type)).toEqual(["paragraph", "code", "media", "paragraph", "code", "code", "code"]);
    expect(unit.gradingRules[0].blockId).toBe("code-1");
    await page.reload(); const reader = page.getByRole("region", { name: "교안 설명", exact: true });
    await ordered(reader.getByText("앞 설명", { exact: true }), reader.getByRole("img"), reader.getByText("뒤 설명", { exact: true }));
    await showReaderPane(page);
    await page.getByRole("tab", { name: "코딩 2", exact: true }).click();
    await expect(page.getByLabel("실행할 Python 코드").last()).toHaveText("student = Student()");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  });
}

test("학생도 두 코드 블록 사이의 이미지를 작성 순서대로 읽는다", async ({ page }) => {
  await mediaFixture(page);
  const original = JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
  const unit = { ...original.units[0], contentBlocks: [{ id: "c1", type: "code", purpose: "example", language: "python", code: "print(1)" }, { id: "m1", type: "media", uploadId: "701", alt: "입력과 출력 흐름" }, { id: "c2", type: "code", purpose: "example", language: "python", code: "print(2)" }], attachments: [{ id: 701, type: "FILE", name: "입력과 출력 흐름", url: "/api/v1/lesson-attachment-files/701/content", sequence: 1, visibility: "STUDENT", originalFileName: "flow.png", contentType: "image/png", sizeBytes: 100, uploadId: 701 }] };
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [{ ...original, units: [unit] }], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "샘플학생01");
  const reader = page.getByRole("region", { name: "교안 설명", exact: true });
  await ordered(reader.locator("pre").first(), reader.getByRole("img"), reader.locator("pre").last());
  await expect(page.getByRole("button", { name: "챕터 편집", exact: true })).toHaveCount(0);
});

test("Markdown 업로드 도중 닫으면 늦은 완료로 원문이나 자료가 추가되지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { lessonUploadDelayMs: 800 });
  const file = await mediaFixture(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await page.getByRole("tab", { name: "Markdown 편집", exact: true }).click();
  const markdown = page.getByRole("textbox", { name: "교안 Markdown", exact: true }); const original = await markdown.inputValue();
  await page.getByRole("button", { name: "이미지와 동영상 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "자료 추가" });
  await dialog.getByLabel("자료명").fill("취소할 이미지"); await dialog.getByLabel("파일 선택").setInputFiles(file);
  const started = page.waitForRequest(request => request.method() === "PUT" && request.url().includes("lesson-attachment-upload-targets"));
  await waitForLessonAutosave(page);
  await dialog.getByRole("button", { name: "추가", exact: true }).click(); await started;
  await dialog.getByRole("button", { name: "닫기", exact: true }).click(); await expect(dialog).toHaveCount(0);
  await expect(markdown).toHaveValue(original); await expect(markdown).toBeFocused();
  await waitForLessonAutosave(page);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  expect(mock.getLessonMutations()).toHaveLength(0);
  expect(mock.getLessonUploadRequests().some(item => item.method === "COMPLETE")).toBe(false);
  await expect(markdown).toHaveValue(original);
});
