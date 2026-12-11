import { openPaper, pageTool } from "./support/lesson-authoring";
import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

const movie = readFileSync(new URL("./fixtures/sample-h264.mov", import.meta.url));

async function mediaRoutes(page: Page, body = movie) {
  await page.route("**/api/v1/lesson-attachment-files/*/media", route => route.fulfill({ json: { url: "https://media.example/recording.mov", contentType: "video/quicktime" } }));
  await page.route("https://media.example/recording.mov", route => route.fulfill({ contentType: "video/quicktime", body }));
}

async function checkMovie(container: Locator) {
  // Bundled Linux Chromium lacks H.264; macOS uses its system decoder.
  // Check browser capability independently, then require playback OR our error UI.
  const supportsH264 = await container.evaluate(() => Boolean(document.createElement("video").canPlayType('video/mp4; codecs="avc1.42E01E"')));
  const video = container.getByLabel("화면 녹화 예제", { exact: true });
  if (!supportsH264) {
    await expect(container.getByRole("status")).toContainText("H.264 MP4");
    await expect(container.getByRole("button", { name: "자료 다시 불러오기", exact: true })).toBeVisible();
    await expect(video).toHaveCount(0);
    return container.getByRole("status");
  }
  await playMovie(video);
  return video;
}

async function playMovie(video: Locator) {
  await expect(video).toHaveAttribute("controls", ""); await expect(video).not.toHaveAttribute("autoplay", "");
  await expect.poll(() => video.evaluate((node: HTMLVideoElement) => node.readyState)).toBeGreaterThanOrEqual(2);
  await video.evaluate(async (node: HTMLVideoElement) => { node.muted = true; node.currentTime = 0; await node.play(); });
  await expect.poll(() => video.evaluate((node: HTMLVideoElement) => node.currentTime)).toBeGreaterThan(0);
  expect(await video.evaluate((node: HTMLVideoElement) => ({ width: node.videoWidth, height: node.videoHeight, error: node.error?.code ?? null }))).toEqual({ width: 160, height: 96, error: null });
  await video.evaluate((node: HTMLVideoElement) => node.pause());
}

for (const width of [1280, 768, 390]) for (const mode of ["일반", "Markdown", "자료"]) test(`${width}px ${mode}에서 MOV를 선택·저장하고 본문 재생 또는 코덱 안내를 확인한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await mediaRoutes(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  if (mode === "일반") {
    await page.getByRole("button", { name: "2번 블록 뒤에 추가", exact: true }).click();
    await page.getByRole("group", { name: "2번째 위치에 추가할 블록" }).getByRole("button", { name: "이미지와 동영상", exact: true }).click();
  } else if (mode === "Markdown") {
    await page.getByRole("tab", { name: "Markdown 편집", exact: true }).click();
    await page.getByRole("button", { name: "이미지와 동영상 추가", exact: true }).click();
  } else {
    await pageTool(page, "첨부 자료");
    await page.getByRole("button", { name: "자료 추가", exact: true }).click();
    await page.getByRole("dialog").getByLabel("자료 유형").selectOption("file");
  }
  const dialog = page.getByRole("dialog", { name: "자료 추가" });
  const picker = dialog.getByLabel("파일 선택");
  expect((await picker.getAttribute("accept"))?.split(",")).toEqual(expect.arrayContaining([".mov", "video/quicktime"]));
  await expect(dialog).toContainText("MP4, WebM, MOV");
  if (mode === "일반") await page.screenshot({ animations: "disabled", path: `.impeccable/review/mov-picker-${width}.png` });
  await dialog.getByLabel("자료명").fill("화면 녹화 예제");
  const choosing = page.waitForEvent("filechooser"); await picker.click();
  await (await choosing).setFiles({ name: "화면 기록.mov", mimeType: "video/quicktime", buffer: movie });
  await dialog.getByRole("button", { name: "추가", exact: true }).click(); await expect(dialog).toHaveCount(0);
  if (mode !== "자료") {
    await page.getByRole("button", { name: "저장", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toBeVisible();
  } else {
    await expect.poll(() => mock.getLessonMutations().length).toBeGreaterThan(0);
    await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toHaveCount(0);
  }
  await page.getByRole("button", { name: "보기 화면", exact: true }).click();
  await checkMovie(page.getByRole("region", { name: "교안 설명", exact: true }));
  const unit = (mock.getLessonMutations().at(-1)!.units as { attachments: { contentType: string }[]; contentBlocks: { type: string }[] }[])[0];
  expect(unit.attachments[0].contentType).toBe("video/quicktime");
  expect(unit.contentBlocks.filter(block => block.type === "media")).toHaveLength(1);
  await page.reload();
  const reader = page.getByRole("region", { name: "교안 설명", exact: true });
  const video = await checkMovie(reader);
  await video.scrollIntoViewIfNeeded();
  if (mode === "일반") await page.screenshot({ animations: "disabled", path: `.impeccable/review/mov-reader-${width}.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test("MOV 디코딩 실패는 변환 안내를 제공하고 다시 불러올 수 있다", async ({ page }) => {
  await mediaRoutes(page, Buffer.from("unsupported video content"));
  const original = JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
  const unit = { ...original.units[0], contentBlocks: [{ id: "mov", type: "media", uploadId: "701", alt: "화면 녹화 예제" }], attachments: [{ id: 701, type: "FILE", name: "화면 녹화 예제", url: "/api/v1/lesson-attachment-files/701/content", sequence: 1, visibility: "STUDENT", originalFileName: "recording.mov", contentType: "video/quicktime", sizeBytes: movie.length, uploadId: 701 }] };
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [{ ...original, units: [unit] }], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "샘플학생01");
  const reader = page.getByRole("region", { name: "교안 설명", exact: true });
  await expect(reader.getByRole("status")).toContainText("H.264 MP4");
  await page.screenshot({ animations: "disabled", path: ".impeccable/review/mov-error-1280.png" });
  await page.unroute("https://media.example/recording.mov");
  await page.route("https://media.example/recording.mov", route => route.fulfill({ contentType: "video/quicktime", body: movie }));
  const reloaded = page.waitForResponse("https://media.example/recording.mov");
  await reader.getByRole("button", { name: "자료 다시 불러오기", exact: true }).click();
  expect((await reloaded).ok()).toBe(true);
  await checkMovie(reader);
});
