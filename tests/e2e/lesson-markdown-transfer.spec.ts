import { readFileSync } from "node:fs";
import type { Download, Page } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

async function bytes(download: Download) { return readFileSync((await download.path())!); }
async function fixture(page: Page) {
  const original = JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
  const attachments = [
    { id: 701, uploadId: 701, type: "FILE", name: "흐름 그림", originalFileName: "흐름 그림.png", contentType: "image/png", sizeBytes: 3, visibility: "STUDENT", sequence: 1, url: "/api/v1/lesson-attachment-files/701/content" },
    { id: 702, uploadId: 702, type: "FILE", name: "화면 녹화", originalFileName: "화면 녹화.mov", contentType: "video/quicktime", sizeBytes: 3, visibility: "INSTRUCTOR", sequence: 2, url: "/api/v1/lesson-attachment-files/702/content" },
  ];
  const first = { ...original, title: "이미지와 영상이 있는 챕터", units: [{ ...original.units[0], attachments, contentBlocks: [
    { id: "a", type: "paragraph", text: "앞 설명" }, { id: "m", type: "media", uploadId: "701", alt: "흐름 그림" },
    { id: "h", type: "heading", level: 2, text: "본문 소제목" }, { id: "v", type: "media", uploadId: "702", alt: "화면 녹화" },
    { id: "b", type: "paragraph", text: "뒤 설명" },
  ] }] };
  const second = { ...original, id: 202, title: "첨부 없는 챕터", units: [{ ...original.units[1], attachments: [] }] };
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [first, second], page: 0, size: 100, totalElements: 2, totalPages: 1 } }));
  await page.route("**/api/v1/lessons/*/progress", route => {
    const id = Number(route.request().url().match(/lessons\/(\d+)/)![1]);
    return route.fulfill({ json: { lessonId: id, units: [{ unitId: id === 201 ? 401 : 402, sequence: 1, attemptCount: 0, finalResult: null, completedAt: null, canProceed: true, completionType: "READING", submissionBlockIds: [], visitedAt: null }] } });
  });
  await page.route("**/api/v1/lesson-attachment-files/*/content", route => route.fulfill({ body: Buffer.from([1, 2, 3]), contentType: "application/octet-stream" }));
}
for (const width of [1280, 768, 390]) test(`${width}px 양식 안내·다운로드·실제 업로드가 두 페이지 챕터로 연결된다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&view=import"); await loginAs(page, "관리자");
  const guide = page.getByRole("region", { name: "Markdown 작성 양식" });
  await expect(guide.getByText("챕터 1개로 등록", { exact: true })).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await guide.getByRole("button", { name: "양식 다운로드", exact: true }).click();
  const download = await downloadPromise; const content = await bytes(download);
  expect(download.suggestedFilename()).toBe("교안-작성-양식.md");
  await page.screenshot({ path: `.impeccable/review/markdown-guide-${width}.png`, fullPage: true });
  await guide.getByText("작성 예시와 지원 형식 보기", { exact: true }).click();
  await expect(guide.getByLabel("Markdown 작성 예시")).toContainText("# 파이썬 첫걸음");
  await guide.getByText("작성 예시와 지원 형식 보기", { exact: true }).click();
  await page.getByLabel("Markdown 파일 선택", { exact: true }).setInputFiles({ name: download.suggestedFilename(), mimeType: "text/markdown", buffer: content });
  await expect(page.getByRole("heading", { name: "1. 화면에 출력하기", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "2. 직접 연습하기", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "1개 챕터 등록", exact: true }).click();
  await expect(page.getByText("1/1개 챕터 등록", { exact: true })).toBeVisible();
  expect((mock.getLessonMutations()[0].units as unknown[]).length).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});
for (const width of [1280, 768, 390]) test(`${width}px 교안 ZIP에 원본과 상대 경로를 담고 개별 Markdown도 내려받는다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 }); await fixture(page);
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  const manager = page.getByRole("region", { name: "교안 관리", exact: true });
  await expect(manager).toBeVisible();
  await page.screenshot({ path: `.impeccable/review/markdown-manager-${width}.png`, fullPage: true });
  const buttons = await manager.getByRole("button", { name: /^(교안 다운로드|Markdown 가져오기)$/ }).all();
  const [downloadBox, importBox] = await Promise.all(buttons.map(button => button.boundingBox()));
  expect(Math.abs(downloadBox!.height - importBox!.height)).toBeLessThanOrEqual(1);
  await manager.getByRole("button", { name: "교안 다운로드", exact: true }).click();
  await expect(page).toHaveURL(/view=export/);
  await page.screenshot({ path: `.impeccable/review/markdown-export-${width}.png`, fullPage: true });
  let pending = page.waitForEvent("download"); await page.getByRole("button", { name: "ZIP 다운로드", exact: true }).click();
  const zip = unzipSync(await bytes(await pending));
  const files = Object.keys(zip); expect(files.filter(name => name.endsWith(".md"))).toHaveLength(2);
  expect(files.filter(name => name.startsWith("assets/"))).toHaveLength(2);
  expect([...zip["assets/702-화면 녹화.mov"]]).toEqual([1, 2, 3]);
  const text = strFromU8(zip["01-이미지와 영상이 있는 챕터.md"]);
  expect(text).toContain("<video controls"); expect(text).toContain("<!-- campus-os:page -->");
  expect(text.indexOf("![흐름 그림]")).toBeGreaterThan(text.indexOf("앞 설명"));
  expect(text.indexOf("![흐름 그림]")).toBeLessThan(text.indexOf("본문 소제목"));
  await expect(page.getByRole("region", { name: "교안 다운로드" }).getByRole("status")).toContainText("파일을 준비했습니다");
  await page.getByLabel("다운로드 범위", { exact: true }).selectOption("202");
  pending = page.waitForEvent("download"); await page.getByRole("button", { name: "Markdown 파일 다운로드", exact: true }).click();
  const chapter = await pending; expect(chapter.suggestedFilename()).toBe("첨부 없는 챕터.md");
  expect((await bytes(chapter)).toString()).toContain("# 첨부 없는 챕터");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});
test("첨부 오류는 전체 다운로드를 멈추고 재시도할 수 있다", async ({ page }) => {
  await fixture(page); let failed = false; let downloads = 0; page.on("download", () => { downloads++; });
  await page.route("**/api/v1/lesson-attachment-files/702/content", route => { if (!failed) { failed = true; return route.fulfill({ status: 403, json: { message: "파일 권한을 확인해 주세요." } }); } return route.fallback(); });
  await page.goto("/lessons?collection=601&view=export"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "ZIP 다운로드", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("화면 녹화.mov"); expect(downloads).toBe(0);
  const pending = page.waitForEvent("download"); await page.getByRole("button", { name: "다시 다운로드", exact: true }).click(); await pending;
  expect(downloads).toBe(1);
});
test("다운로드 준비 취소와 화면 이탈은 늦은 파일 저장을 막는다", async ({ page }) => {
  await fixture(page); let release!: () => void; let started!: () => void;
  let hold = new Promise<void>(resolve => { release = resolve; }); let requestStarted = new Promise<void>(resolve => { started = resolve; });
  await page.route("**/api/v1/lesson-attachment-files/701/content", async route => { started(); await hold; try { await route.fulfill({ body: Buffer.from([1, 2, 3]) }); } catch { /* Browser canceled the request. */ } });
  let downloads = 0; page.on("download", () => { downloads++; });
  await page.goto("/lessons?collection=601&view=export"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "ZIP 다운로드", exact: true }).click(); await requestStarted;
  let canceled = page.waitForEvent("requestfailed", request => request.url().endsWith("/lesson-attachment-files/701/content"));
  await page.getByRole("button", { name: "준비 취소", exact: true }).click();
  await canceled; release();
  await expect(page.getByRole("region", { name: "교안 다운로드" }).getByRole("status")).toHaveText("다운로드 준비를 취소했습니다.");
  hold = new Promise(resolve => { release = resolve; }); requestStarted = new Promise(resolve => { started = resolve; });
  await page.getByRole("button", { name: "ZIP 다운로드", exact: true }).click(); await requestStarted;
  canceled = page.waitForEvent("requestfailed", request => request.url().endsWith("/lesson-attachment-files/701/content"));
  await page.getByRole("button", { name: "교안 관리로 돌아가기", exact: true }).click();
  // A router click can return before the export screen unmounts and aborts its request.
  await expect(page.getByRole("region", { name: "교안 관리", exact: true })).toBeVisible();
  await canceled; release();
  expect(downloads).toBe(0);
});
test("학생의 직접 다운로드 주소에는 관리 기능을 노출하지 않는다", async ({ page }) => {
  await fixture(page); await page.goto("/lessons?collection=601&view=export"); await loginAs(page, "샘플학생01");
  await expect(page).toHaveURL(/collection=601$/);
  await expect(page.getByRole("heading", {name:"강의 목차"})).toBeVisible();
  await expect(page.getByRole("region", { name: "교안 다운로드" })).toHaveCount(0);
});

test("강사용 HTML을 오프라인에서 열어도 학생 작품과 강사 개인 메모가 포함되지 않는다", async ({ page, browser }, testInfo) => {
  await fixture(page);
  await page.route("**/lesson-collections/601/studio**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/guide")) return route.fulfill({json:{explanation:"페이지 해설",instructorNote:"private-guide-marker"}});
    if (path.endsWith("/fonts")) return route.fulfill({json:{version:0,active:null,fonts:[]}});
    return route.fulfill({json:{templates:[],mine:[{title:"private-work-marker"}]}});
  });
  await page.goto("/lessons?collection=601&view=export");
  await loginAs(page, "관리자");
  const pending = page.waitForEvent("download");
  await page.getByRole("button",{name:"강사용 HTML 다운로드"}).click();
  const download = await pending;
  const file = testInfo.outputPath("강의실.html");
  await download.saveAs(file);
  const content = readFileSync(file, "utf8");
  expect(content).not.toContain("private-guide-marker");
  expect(content).not.toContain("private-work-marker");
  const context = await browser.newContext({offline:true});
  try {
    const offline = await context.newPage();
    await offline.goto(new URL("file://" + file).href);
    await offline.getByText("1. 이미지와 영상이 있는 챕터", {exact:true}).click();
    await offline.locator("details.chapter[open] button").first().click();
    await expect(offline.getByText("앞 설명", {exact:true})).toBeVisible();
    await offline.getByText("해설 보기", {exact:true}).click();
    await expect(offline.getByText("페이지 해설", {exact:true})).toBeVisible();
  } finally { await context.close(); }
});
