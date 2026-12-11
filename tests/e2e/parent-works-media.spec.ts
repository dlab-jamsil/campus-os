import { expect, test, type Page, type Route } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { enterParent, installParentMock } from "./support/parent-fixture";

// Synthetic eight-second WebM (see portfolio-media.spec.ts) served as a BE #384 signed read URL.
const bytes = readFileSync(new URL("./fixtures/portfolio-demo.webm", import.meta.url));
const base = { courseId: 71, courseName: "Python C1", description: "버튼을 누르면 화면이 바뀌는 작품입니다.", tool: "TKINTER", sourceUrl: "https://github.com/example/card", mediaAltText: null, featured: false, publicComment: null, publishedAt: "2026-12-01T03:00:00Z" };

function serveVideo(route: Route) {
  const range = route.request().headers().range?.match(/bytes=(\d+)-(\d*)/);
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1;
  return route.fulfill({ status: range ? 206 : 200, contentType: "video/webm", body: bytes.subarray(start, end + 1), headers: {
    "Accept-Ranges": "bytes", "Content-Length": String(end - start + 1),
    ...(range ? { "Content-Range": `bytes ${start}-${end}/${bytes.length}` } : {}),
  } });
}

/** Parent projection only: each read re-signs the uploaded video URL like BE PortfolioMedia.resolve. */
async function setup(page: Page, extra: object[] = []) {
  const { calls } = await installParentMock(page);
  let reads = 0, media: "ok" | "fail" = "ok";
  await page.route("https://media.example/**", route => {
    expect(route.request().headers().cookie).toBeUndefined();
    return media === "ok" ? serveVideo(route) : route.fulfill({ status: 403, body: "expired" });
  });
  await page.route("**/api/v1/parent/works?*", route => {
    reads++;
    const video = { ...base, id: 11, title: "내 소개 카드", featured: true, mediaType: "VIDEO", mediaUrl: `https://media.example/portfolio-media/801?signature=${reads}`, mediaAltText: "소개 카드 버튼과 화면이 바뀌는 실행 영상", publicComment: "버튼과 화면 연결을 잘 표현했어요." };
    return route.fulfill({ json: { items: [video, ...extra], total: 1 + extra.length, page: 0, size: 20 } });
  });
  await enterParent(page, "/parent/works");
  await expect(page.getByRole("heading", { name: "내 소개 카드" })).toBeVisible();
  return { calls, reads: () => reads, setMedia: (next: "ok" | "fail") => { media = next; } };
}

test("승인 작품 영상은 카드 안에서 재생하고 만료 주소는 학부모 목록 재조회로 복구한다", async ({ page }) => {
  const state = await setup(page);
  const video = page.getByRole("group", { name: "내 소개 카드 영상" }).locator("video");
  await expect(video).toHaveAttribute("aria-label", "소개 카드 버튼과 화면이 바뀌는 실행 영상");
  await expect(video).toHaveJSProperty("readyState", 4);
  await expect(page.getByRole("link", { name: /영상 링크 열기/ })).toHaveCount(0);
  await video.evaluate((element: HTMLVideoElement) => { element.currentTime = 1; });
  await expect(video).toHaveJSProperty("seeking", false);
  const before = state.reads();
  // The buffered signed URL expired; the element reports an error and must re-read the parent projection.
  await video.dispatchEvent("error");
  await expect.poll(state.reads).toBeGreaterThan(before);
  await expect(video).toHaveAttribute("src", new RegExp(`signature=${state.reads()}`));
  await expect(video).toHaveJSProperty("readyState", 4);
  await expect(video).toHaveJSProperty("currentTime", 1);
  await expect(page.getByRole("alert")).toHaveCount(0);
  // Guardians never reach the internal portfolio API; renewal stays inside the BE #383 projection.
  expect(state.calls.every(call => call.path.startsWith("/api/v1/parent/") || call.path === "/api/v1/public/campuses/1/curriculum")).toBe(true);
});

test("새 주소로도 재생하지 못하면 대체 자료와 다시 시도를 안내하고 키보드로 복구한다", async ({ page }) => {
  const state = await setup(page);
  const region = page.getByRole("group", { name: "내 소개 카드 영상" });
  state.setMedia("fail");
  await region.locator("video").evaluate((element: HTMLVideoElement) => element.load());
  const alert = region.getByRole("alert");
  await expect(alert).toContainText("영상을 재생하지 못했어요");
  await expect(alert).toContainText("아래 작품 설명과 작품 링크로 먼저 확인해 주세요.");
  await expect(region.locator("video")).toBeHidden();
  expect(state.reads()).toBeGreaterThanOrEqual(2);
  await expect(alert.getByRole("link", { name: "새 창에서 영상 열기" })).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.getByRole("link", { name: "작품 링크 열기" })).toBeVisible();
  state.setMedia("ok");
  const retry = alert.getByRole("button", { name: "다시 시도" });
  await retry.focus(); await page.keyboard.press("Enter");
  await expect(region.locator("video")).toBeVisible();
  await expect(region.locator("video")).toHaveJSProperty("readyState", 4);
  await expect(region.getByRole("alert")).toHaveCount(0);
  await expect(region).toBeFocused();
});

test("외부 영상 사이트·재생할 수 없는 형식·주소 없는 영상을 구분해 안내한다", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLMediaElement.prototype.canPlayType;
    HTMLMediaElement.prototype.canPlayType = function (type: string) { return type === "video/quicktime" ? "" : original.call(this, type); };
  });
  const state = await setup(page, [
    { ...base, id: 12, title: "유튜브 발표", tool: "SCRATCH", sourceUrl: null, mediaType: "VIDEO", mediaUrl: "https://www.youtube.com/watch?v=demo" },
    { ...base, id: 13, title: "아이폰 녹화", mediaType: "VIDEO", mediaUrl: "https://media.example/recording.mov" },
    { ...base, id: 14, title: "정리 중인 영상", mediaType: "VIDEO", mediaUrl: null },
    { ...base, id: 15, title: "위험한 주소", mediaType: "VIDEO", mediaUrl: "javascript:alert(1)//x.mov" },
  ]);
  const card = (title: string) => page.getByRole("article").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(page.locator("video")).toHaveCount(1);
  await expect(card("유튜브 발표")).toContainText("이 영상은 외부 사이트에서 재생돼요.");
  await expect(card("유튜브 발표")).not.toContainText("먼저 확인해 주세요.");
  await expect(card("정리 중인 영상")).toContainText("아래 작품 설명과 작품 링크로 먼저 확인해 주세요.");
  const external = card("유튜브 발표").getByRole("link", { name: "영상 열기 (새 창)" });
  await expect(external).toHaveAttribute("target", "_blank");
  await expect(external).toHaveAttribute("rel", "noopener noreferrer");
  await expect(card("아이폰 녹화")).toContainText("이 기기에서는 영상을 바로 재생할 수 없어요.");
  await expect(card("아이폰 녹화").getByRole("link", { name: "새 창에서 영상 열기" })).toBeVisible();
  await expect(card("정리 중인 영상")).toContainText("영상을 지금 볼 수 없어요.");
  await expect(card("위험한 주소")).toContainText("영상을 지금 볼 수 없어요.");
  await expect(page.locator('a[href^="javascript:"], video[src^="javascript:"]')).toHaveCount(0);
  await expect(card("위험한 주소").getByRole("link", { name: /영상/ })).toHaveCount(0);
  const before = state.reads();
  await card("정리 중인 영상").getByRole("button", { name: "영상 다시 불러오기" }).click();
  await expect.poll(state.reads).toBeGreaterThan(before);
});

test("허용 호스트의 YouTube·Vimeo 영상은 sandbox 플레이어로 화면 안에서 재생하고 새 창 링크를 함께 둔다", async ({ page }) => {
  const players: string[] = [];
  await page.route(/^https:\/\/(www\.youtube-nocookie\.com|player\.vimeo\.com)\//, route => {
    players.push(route.request().url());
    expect(route.request().headers().referer ?? "").not.toContain("/parent");
    return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>player</title><p>player</p>" });
  });
  await page.route("https://youtube.com.evil.example/**", route => route.abort());
  await setup(page, [
    { ...base, id: 12, title: "유튜브 발표", tool: "SCRATCH", sourceUrl: null, mediaType: "VIDEO", mediaUrl: "https://youtu.be/dQw4w9WgXcQ?t=1m5s&si=share" },
    { ...base, id: 13, title: "비메오 발표", mediaType: "VIDEO", mediaUrl: "https://vimeo.com/76979871" },
    { ...base, id: 14, title: "가짜 유튜브", mediaType: "VIDEO", mediaUrl: "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ" },
  ]);
  const card = (title: string) => page.getByRole("article").filter({ has: page.getByRole("heading", { name: title }) });
  const youtube = card("유튜브 발표").locator("iframe");
  await expect(youtube).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=65&rel=0");
  await expect(youtube).toHaveAttribute("title", "유튜브 발표 실행 영상");
  await expect(youtube).toHaveAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation");
  await expect(youtube).toHaveAttribute("referrerpolicy", "strict-origin");
  await expect(youtube).toHaveAttribute("loading", "lazy");
  await expect(card("유튜브 발표")).not.toContainText("외부 사이트에서 재생돼요");
  const fallback = card("유튜브 발표").getByRole("link", { name: "영상 열기 (새 창)" });
  await expect(fallback).toHaveAttribute("href", "https://youtu.be/dQw4w9WgXcQ?t=1m5s&si=share");
  await expect(fallback).toHaveAttribute("rel", "noopener noreferrer");
  await expect(card("비메오 발표").locator("iframe")).toHaveAttribute("src", "https://player.vimeo.com/video/76979871");
  // 비슷한 이름의 호스트는 플레이어로 만들지 않고 원래 주소 그대로도 열지 않는다(일반 영상 주소로 시도).
  await expect(card("가짜 유튜브").locator("iframe")).toHaveCount(0);
  await expect(page.locator("iframe")).toHaveCount(2);
  await card("비메오 발표").scrollIntoViewIfNeeded();
  await expect.poll(() => players.length).toBe(2);
  const box = (await youtube.boundingBox())!;
  expect(Math.abs(box.width * 9 / 16 - box.height)).toBeLessThanOrEqual(1);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 영상 카드와 대체 안내의 크기·간격·overflow`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.route(/^https:\/\/www\.youtube-nocookie\.com\//, route => route.fulfill({ contentType: "text/html", body: "<!doctype html><body style='margin:0;background:#111;color:#fff;font:14px system-ui;display:grid;place-items:center;height:100vh'>YouTube player</body>" }));
    await setup(page, [
      { ...base, id: 12, title: "유튜브 발표", tool: "SCRATCH", sourceUrl: null, mediaType: "VIDEO", mediaUrl: "https://www.youtube.com/watch?v=demo" },
      { ...base, id: 13, title: "화면 안 유튜브", tool: "SCRATCH", sourceUrl: null, mediaType: "VIDEO", mediaUrl: "https://www.youtube.com/shorts/dQw4w9WgXcQ" },
    ]);
    const video = page.locator("video");
    await expect(video).toHaveJSProperty("readyState", 4);
    const card = page.getByRole("article").first();
    const [videoBox, cardBox] = [await video.boundingBox(), await card.boundingBox()];
    expect(Math.abs(videoBox!.x - cardBox!.x)).toBeLessThanOrEqual(1);
    expect(videoBox!.width).toBeLessThanOrEqual(cardBox!.width);
    expect(videoBox!.height).toBeLessThanOrEqual(341);
    const embedCard = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "화면 안 유튜브" }) });
    const [frameBox, embedCardBox] = [await embedCard.locator("iframe").boundingBox(), await embedCard.boundingBox()];
    expect(Math.abs(frameBox!.x - embedCardBox!.x)).toBeLessThanOrEqual(1);
    expect(frameBox!.width).toBeLessThanOrEqual(embedCardBox!.width);
    expect(Math.abs(frameBox!.width * 9 / 16 - frameBox!.height)).toBeLessThanOrEqual(1);
    const embedLink = embedCard.getByRole("link", { name: "영상 열기 (새 창)" });
    expect((await embedLink.boundingBox())!.height).toBeGreaterThanOrEqual(viewport.width === 390 ? 44 : 40);
    const link = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "유튜브 발표" }) }).getByRole("link", { name: "영상 열기 (새 창)" });
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(viewport.width === 390 ? 44 : 40);
    await expect(link).toHaveCSS("text-decoration-line", "underline");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    if (process.env.CAPTURE_PARENT_WORKS === "1") {
      await embedCard.scrollIntoViewIfNeeded();
      await expect(embedCard.frameLocator("iframe").getByText("YouTube player")).toBeVisible();
      await mkdir("docs/reviews/596", { recursive: true });
      await page.screenshot({ path: `docs/reviews/596/p-works-${viewport.width}.png`, fullPage: true, animations: "disabled" });
    }
  });
}
