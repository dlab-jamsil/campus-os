import { expect, loginAs, test } from "./support/core-flow-fixture";
import type { Page, Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import { reviewCapture } from "./support/review-capture";

const stamp = "2026-12-03T01:00:00Z";
const work = { id: 901, studentId: 4, studentName: "샘플학생01", courseId: 71, courseName: "Python C1", title: "내 소개 카드", description: "버튼을 누르면 내가 좋아하는 것을 보여 주는 작품입니다.", tool: "TKINTER", sourceUrl: "https://github.com/example/card", mediaType: "VIDEO", mediaUrl: "https://media.example/work.webm?signature=1", mediaAltText: "소개 카드 버튼과 화면이 바뀌는 실행 영상", mediaUploadId: 801, uploaderAccountId: 3, uploaderName: "샘플학생01", uploadedOnBehalf: false, reviewerAccountId: 2, reviewerName: "Young", status: "APPROVED", featured: true, reviewNote: null, publicComment: "버튼과 화면 연결을 잘 표현했어요.", submittedAt: stamp, reviewedAt: stamp, publishedAt: stamp, version: 2, createdAt: stamp, updatedAt: stamp };

// Synthetic eight-second WebM with seek metadata, generated locally with FFmpeg.
const bytes = readFileSync(new URL("./fixtures/portfolio-demo.webm", import.meta.url));

function serveVideo(route: Route) {
  const range = route.request().headers().range?.match(/bytes=(\d+)-(\d*)/);
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1;
  return route.fulfill({ status: range ? 206 : 200, contentType: "video/webm", body: bytes.subarray(start, end + 1), headers: {
    "Accept-Ranges": "bytes", "Content-Length": String(end - start + 1),
    ...(range ? { "Content-Range": `bytes ${start}-${end}/${bytes.length}` } : {}),
  } });
}

async function setup(page: Page) {
  await page.clock.install();
  let reads = 0;
  let denied = false;
  await page.route("https://media.example/**", route => {
    expect(route.request().headers().authorization).toBeUndefined();
    expect(route.request().headers().cookie).toBeUndefined();
    expect(route.request().headers().referer).toBeUndefined();
    return serveVideo(route);
  });
  await page.route("**/api/v1/portfolio/**", route => {
    reads++;
    return denied ? route.fulfill({ status: 403, json: { message: "조회 권한이 없습니다." } }) : route.fulfill({ json: { items: [{ ...work, mediaUrl: `https://media.example/work.webm?signature=${reads}` }], total: 1, page: 0, size: 20 } });
  });
  await page.goto("/portfolio"); await loginAs(page, "샘플학생01");
  await page.getByRole("button", { name: `${work.title} 상세 보기` }).click();
  await expect(page.locator("video")).toHaveJSProperty("readyState", 4);
  return { deny: () => { denied = true; }, reads: () => reads };
}

test("45초·90초 갱신은 재생 src를 유지하고 오류 때만 최신 주소로 복구한다", async ({ page }) => {
  const state = await setup(page);
  const video = page.locator("video");
  const original = await video.getAttribute("src");
  await expect(video).not.toHaveAttribute("crossorigin");
  await video.evaluate((element: HTMLVideoElement) => {
    element.currentTime = 0.5;
    element.dataset.reloads = "0";
    element.addEventListener("loadstart", () => { element.dataset.reloads = String(Number(element.dataset.reloads) + 1); });
  });
  const before = state.reads();
  await page.clock.fastForward(45_001);
  await expect.poll(state.reads).toBeGreaterThan(before);
  await expect(video).toHaveAttribute("src", original!);
  await expect(video).toHaveJSProperty("paused", true);
  await video.evaluate((element: HTMLVideoElement) => element.play());
  const playingRead = state.reads();
  await page.clock.fastForward(45_001);
  await expect.poll(state.reads).toBeGreaterThan(playingRead);
  await expect(video).toHaveAttribute("src", original!);
  await expect(video).toHaveAttribute("data-reloads", "0");
  await expect(video).toHaveJSProperty("paused", false);
  const position = await video.evaluate((element: HTMLVideoElement) => element.currentTime);
  // Chromium has buffered the small fixture; inject the expired Range error event.
  await video.dispatchEvent("error");
  await expect(video).toHaveAttribute("src", new RegExp(`signature=${state.reads()}`));
  await expect(video).toHaveJSProperty("readyState", 4);
  await expect(video).toHaveJSProperty("paused", false);
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThanOrEqual(position);
  await expect(video).toHaveAttribute("data-reloads", "1");
  state.deny(); await page.clock.fastForward(45_001);
  await expect(video).toHaveCount(0);
  await expect(page.getByRole("alert")).toBeVisible();
});

test("보관한 서명도 오래되면 오류 복구 전에 인증 조회를 갱신한다", async ({ page }) => {
  const state = await setup(page);
  const video = page.locator("video");
  await page.clock.fastForward(45_001);
  await expect.poll(state.reads).toBeGreaterThan(1);
  const before = state.reads();
  // Advance wall time without firing the polling timer: the saved URL is stale.
  const now = await page.evaluate(() => Date.now());
  await page.clock.setSystemTime(now + 60_000);
  let releaseRefresh!: () => void;
  const refreshGate = new Promise<void>(resolve => { releaseRefresh = resolve; });
  await page.route("**/api/v1/portfolio/**", async route => {
    await refreshGate;
    await route.fallback();
  });
  // The old resource can finish seeking while the authenticated refresh is pending.
  await video.evaluate((element: HTMLVideoElement) => new Promise<void>(resolve => {
    element.addEventListener("canplay", () => resolve(), { once: true });
    element.currentTime = 1;
    element.dispatchEvent(new Event("error"));
  }));
  releaseRefresh();
  await expect.poll(state.reads).toBeGreaterThan(before);
  await expect(video).toHaveAttribute("src", new RegExp(`signature=${state.reads()}`));
  await expect(video).toHaveJSProperty("readyState", 4);
  await expect(video).toHaveJSProperty("currentTime", 1);
  await expect(video).toHaveJSProperty("seeking", false);
  await expect(video).toHaveJSProperty("paused", true);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`영상 대체와 도구별 실행 안내·인접 배치 ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport); await setup(page);
    const dialog = page.getByRole("dialog");
    // 실행 지원 계약이 없는 도구는 비활성 실행 버튼 없이 영상 대체 방법만 안내한다.
    await expect(dialog.getByRole("button", { name: /실행/ })).toHaveCount(0);
    await expect(dialog.getByRole("heading", { name: "실행 영상으로 보기" })).toBeVisible();
    await expect(dialog).toContainText("tkinter 프로그램은 브라우저에서 실행할 수 없어 실행 영상으로 확인해요.");
    await expect(page.locator("iframe")).toHaveCount(0);
    const link = dialog.getByRole("link", { name: "코드 열기 (새 창)" });
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    const bounds = await page.locator("video").boundingBox();
    const linkBounds = await link.boundingBox();
    expect(bounds!.width).toBeLessThan(viewport.width);
    expect(bounds!.y).toBeGreaterThanOrEqual(linkBounds!.y + linkBounds!.height);
    expect(linkBounds!.height).toBeGreaterThanOrEqual(viewport.width === 390 ? 44 : 40);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await page.screenshot({ path: reviewCapture(`495-portfolio-media/viewer-${viewport.width}.png`), animations: "disabled" });
  });
}

test("미디어 오류는 인증 조회로 새 주소를 받아 재생을 복구한다", async ({ page }) => {
  const state = await setup(page);
  await page.route("https://media.example/**", route => route.abort());
  // Force a real transport failure on the buffered URL; automatic refresh also fails.
  await page.locator("video").evaluate((element: HTMLVideoElement) => element.load());
  await expect(page.getByRole("button", { name: "첨부 다시 불러오기" })).toBeVisible();
  await page.unroute("https://media.example/**");
  // Supply valid bytes again after the intentional media transport failure.
  await page.route("https://media.example/**", serveVideo);
  const before = state.reads(); await page.getByRole("button", { name: "첨부 다시 불러오기" }).click();
  await expect.poll(state.reads).toBeGreaterThan(before);
  await expect(page.locator("video")).toHaveJSProperty("readyState", 4);
  await expect(page.getByRole("button", { name: "첨부 다시 불러오기" })).toHaveCount(0);
});
