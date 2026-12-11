import { openPaper, pageTool } from "./support/lesson-authoring";
import { readFileSync } from "node:fs";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

for (const width of [1280, 768, 390]) for (const role of ["샘플학생01", "관리자"]) test(`${width}px ${role} 기존 이미지 첨부는 교안 본문에서 한 번만 보이고 비공개 자료는 숨긴다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  const encoded = await page.evaluate(() => {
    const canvas = document.createElement("canvas"); canvas.width = 640; canvas.height = 200;
    const ctx = canvas.getContext("2d")!; ctx.fillStyle = "#e4f5eb"; ctx.fillRect(0, 0, 640, 200);
    ctx.fillStyle = "#177046"; ctx.font = "28px sans-serif"; ctx.fillText("input → process → output", 70, 110);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const original = JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
  const attachment = (id: number, visibility = "STUDENT", contentType = "image/png") => ({ id, type: "FILE", name: id === 702 ? "비공개 이미지" : id === 703 ? "연습 문서" : "입력과 출력 흐름", url: `/api/v1/lesson-attachment-files/${id}/content`, sequence: id - 700, visibility, originalFileName: `${id}.png`, contentType, sizeBytes: 100, uploadId: id });
  const unit = { ...original.units[0], contentBlocks: [{ id: "intro", type: "paragraph", text: "이미지를 보며 프로그램의 실행 순서를 살펴보세요." }, { id: "private", type: "media", uploadId: "702", alt: "비공개 이미지" }], attachments: [attachment(701), attachment(702, "INSTRUCTOR"), attachment(703, "STUDENT", "application/pdf")] };
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [{ ...original, units: [unit] }], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  await page.route("**/api/v1/lesson-attachment-files/701/media", route => route.fulfill({ json: { url: null, contentType: "image/png" } }));
  await page.route("**/api/v1/lesson-attachment-files/701/content", route => route.fulfill({ contentType: "image/png", body: Buffer.from(encoded, "base64") }));
  let privateReads = 0;
  await page.route("**/api/v1/lesson-attachment-files/702/**", route => {
    privateReads++;
    return route.request().url().endsWith("/media") ? route.fulfill({ json: { url: null, contentType: "image/png" } }) : route.fulfill({ contentType: "image/png", body: Buffer.from(encoded, "base64") });
  });
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, role);
  const picture = page.getByRole("region", { name: "교안 설명", exact: true }).getByRole("img", { name: "입력과 출력 흐름", exact: true });
  await expect(picture).toHaveCount(1);
  await expect.poll(() => picture.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(640);
  await expect(page.getByRole("link", { name: "파일 보기", exact: true })).toHaveCount(1);
  expect(privateReads).toBe(0); await expect(page.getByText("비공개 이미지", { exact: true })).toHaveCount(0);
  if (role === "샘플학생01") await page.screenshot({ path: `.impeccable/review/inline-reader-${width}.png`, fullPage: true });
  if (role === "관리자") {
    await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
    await page.getByRole("button", { name: "보기 화면", exact: true }).click();
    const preview = page.getByRole("region", { name: "교안 설명", exact: true });
    await expect(preview.getByRole("img", { name: "입력과 출력 흐름", exact: true })).toHaveCount(1);
    await expect.poll(() => preview.getByRole("img").evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(640);
    await expect(preview.getByRole("img", { name: "비공개 이미지", exact: true })).toHaveCount(0);
    await openPaper(page);
    await expect(page.getByRole("region", { name: "교안 본문 편집" }).getByRole("img", { name: "비공개 이미지", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "보기 화면", exact: true }).click();
    await preview.screenshot({ path: `.impeccable/review/preview-media-${width}.png` });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  unit.contentBlocks.push({ id: "placed", type: "media", uploadId: "701", alt: "입력과 출력 흐름" });
  await page.reload(); await expect(picture).toHaveCount(1);
});

for (const width of [1280, 768, 390]) test(`${width}px 본문을 먼저 편집하고 긴 페이지에서도 저장할 수 있다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await expect(page.getByLabel("챕터명", { exact: true })).toBeHidden();
  await page.getByRole("textbox", { name: "본문 내용", exact: true }).fill("작성 중인 본문을 유지합니다.");
  await expect(page.getByRole("status").filter({ hasText: /자동 저장|저장하고 있습니다|모두 저장/ })).toBeVisible();
  await page.getByRole("textbox", { name: "실습 안내", exact: true }).scrollIntoViewIfNeeded();
  const save = page.getByRole("button", { name: "저장", exact: true });
  await expect(save).toBeInViewport();
  await save.click(); await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toBeVisible();
  await pageTool(page, "챕터 설정");
  await page.getByLabel("챕터명", { exact: true }).fill("정리된 교안 편집");
  await page.getByRole("button", {name:"완료",exact:true}).click();
  await save.click(); await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toBeVisible();
  expect(mock.getLessonMutations().at(-1)?.title).toBe("정리된 교안 편집");
  await page.evaluate(() => { document.querySelectorAll("*").forEach(el => { if (el.scrollTop) el.scrollTop = 0; }); window.scrollTo(0, 0); });
  await page.screenshot({ path: `.impeccable/review/authoring-${width}.png`, fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.reload(); await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "본문 내용", exact: true })).toHaveValue("작성 중인 본문을 유지합니다.");
});
