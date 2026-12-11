import { openPaper } from "./support/lesson-authoring";
import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

async function imageFile(page: Page, width = 640, height = 200) {
  const encoded = await page.evaluate(({ width, height }) => {
    const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
    const context = canvas.getContext("2d")!; context.fillStyle = "#e4f5eb"; context.fillRect(0, 0, width, height);
    context.fillStyle = "#177046"; context.font = "24px sans-serif"; context.fillText("input → process → output", 30, 100);
    return canvas.toDataURL("image/png").split(",")[1];
  }, { width, height });
  return { name: "flow.png", mimeType: "image/png", buffer: Buffer.from(encoded, "base64") };
}
async function routeImage(page: Page, file: Awaited<ReturnType<typeof imageFile>>) {
  await page.route("**/api/v1/lesson-attachment-files/*/media", route => route.fulfill({ json: { url: null, contentType: "image/png" } }));
  await page.route("**/api/v1/lesson-attachment-files/*/content", route => route.fulfill({ contentType: "image/png", body: file.buffer }));
}
async function size(image: Locator) {
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBeTruthy();
  return image.boundingBox();
}

for (const width of [1280, 768, 390]) {
  test(`${width}px 설명 없이 삽입·비율 조절·Markdown 왕복·저장·초기화한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
    const file = await imageFile(page); await routeImage(page, file);
    await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
    await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
    const editor = page.getByRole("region", { name: "교안 본문 편집" });
    await editor.getByRole("button", { name: "1번 블록 뒤에 추가", exact: true }).click();
    await editor.getByRole("group", { name: "1번째 위치에 추가할 블록" }).getByRole("button", { name: "이미지와 동영상", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "자료 추가" });
    await expect(dialog.getByLabel("자료명", { exact: true })).toBeEmpty();
    await dialog.getByLabel("파일 선택").setInputFiles(file);
    await dialog.getByRole("button", { name: "추가", exact: true }).click(); await expect(dialog).toHaveCount(0);
    await editor.getByRole("textbox", { name: "자료 설명", exact: true }).fill("");
    const image = editor.locator("figure img"); const full = await size(image);
    const slider = editor.getByRole("slider", { name: "이미지 크기", exact: true });
    await expect(slider).toHaveValue("100");
    await slider.press("Home"); await expect(slider).toHaveValue("20");
    await slider.press("ArrowRight"); await expect(slider).toHaveValue("21");
    await slider.press("End"); await expect(slider).toHaveValue("100");
    const track = await slider.boundingBox();
    await slider.click({ position: { x: track!.width / 2, y: track!.height / 2 } });
    await expect(slider).toHaveValue("60");
    const reduced = await size(image); expect(reduced!.width / full!.width).toBeCloseTo(0.6, 2); expect(reduced!.width / reduced!.height).toBeCloseTo(3.2, 2);
    await expect(editor.locator("figure figcaption")).toHaveCount(0);
    // Upload notices dismiss themselves; resizing must not depend on one remaining visible.
    await image.scrollIntoViewIfNeeded();
    if (process.env.CAPTURE_MEDIA_SIZE) {
      await page.screenshot({ path: `.impeccable/review/image-size-editor-${width}.png`, fullPage: true });
      await editor.locator("article").filter({ has: page.locator("figure img") }).screenshot({ path: `.impeccable/review/image-size-control-${width}.png` });
    }
    await page.getByRole("tab", { name: "Markdown 편집", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "교안 Markdown", exact: true })).toHaveValue(/!\[\]\(attachment:\d+\) \{width=60%\}/);
    await page.getByRole("tab", { name: "일반 편집", exact: true }).click(); await expect(slider).toHaveValue("60");
    await page.getByRole("button", { name: "저장", exact: true }).click(); await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toBeVisible();
    const unit = (mock.getLessonMutations().at(-1)!.units as { contentBlocks: { type: string; alt?: string; widthPercent?: number }[]; attachments: { name: string }[] }[])[0];
    expect(unit.contentBlocks.find(block => block.type === "media")).toMatchObject({ alt: "", widthPercent: 60 });
    expect(unit.attachments[0].name).toBe("flow.png");
    await page.reload();
    const reader = page.getByRole("region", { name: "교안 설명", exact: true }); const saved = reader.locator("figure img");
    await size(saved); await expect(saved).toHaveCSS("width", /px$/);
    expect(await saved.evaluate(element => element.getBoundingClientRect().width / element.closest("[data-image-frame]")!.getBoundingClientRect().width)).toBeCloseTo(0.6, 2);
    await expect(reader.getByRole("slider")).toHaveCount(0); await expect(reader.locator("figcaption")).toHaveCount(0);
    if (process.env.CAPTURE_MEDIA_SIZE) { await saved.scrollIntoViewIfNeeded(); await page.screenshot({ path: `.impeccable/review/image-size-reader-${width}.png`, fullPage: true }); }
    await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click(); await expect(slider).toHaveValue("60");
    await editor.getByRole("button", { name: "기본 크기", exact: true }).click(); await expect(slider).toHaveValue("100");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  });
}

for (const [imageWidth, imageHeight] of [[160, 100], [400, 1200]]) {
  test(`학생 화면은 ${imageWidth}×${imageHeight} 원본도 비율과 기본 한도를 유지해 줄인다`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await routeImage(page, await imageFile(page, imageWidth, imageHeight));
    const original = JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
    const unit = { ...original.units[0], contentBlocks: [100, 50].map(percent => ({ id: `m${percent}`, type: "media", uploadId: "701", alt: "", widthPercent: percent })), attachments: [{ id: 701, type: "FILE", name: "이미지", url: "/api/v1/lesson-attachment-files/701/content", sequence: 1, visibility: "STUDENT", originalFileName: "flow.png", contentType: "image/png", sizeBytes: 100, uploadId: 701 }] };
    await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [{ ...original, units: [unit] }], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
    await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "샘플학생01");
    const reader = page.getByRole("region", { name: "교안 설명", exact: true });
    const full = await size(reader.locator("img").first()); const half = await size(reader.locator("img").last());
    expect(half!.width / full!.width).toBeCloseTo(0.5, 2); expect(half!.width / half!.height).toBeCloseTo(imageWidth / imageHeight, 2);
    expect(full!.width).toBeLessThanOrEqual(imageWidth); expect(full!.height).toBeLessThanOrEqual(560);
    await expect(reader.getByRole("slider")).toHaveCount(0);
  });
}
