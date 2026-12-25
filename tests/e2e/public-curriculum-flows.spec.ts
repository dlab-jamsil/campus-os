import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installCurriculumBoardMock } from "./support/curriculum-board-fixture";
import { reviewCapture } from "./support/review-capture";

const publicPath = "/public/campuses/1/curriculum";

test("공개 커리큘럼 코드 장애가 교안 로그인과 새로고침을 막지 않는다", async ({ page }) => {
  // Match both the Vite source module and the production chunk.
  await page.route("**/PublicCurriculumApp*", route => route.abort());
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "관리자");
  const reader = page.getByRole("region", { name: "교안 설명", exact: true });
  await expect(reader).toContainText("class는 객체를 만들기 위한 설계도입니다.");
  await page.reload();
  await expect(reader).toContainText("class는 객체를 만들기 위한 설계도입니다.");
});

for (const viewport of [{ width: 320, height: 844 }, { width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 부모님 공개 주소는 로그인 없이 직접 열고 새로고침한다`, async ({ page }) => {
    const calls: { path: string; method: string; authorization: string | undefined }[] = [];
    page.on("request", request => { if (new URL(request.url()).pathname.startsWith("/api/")) calls.push({ path: new URL(request.url()).pathname, method: request.method(), authorization: request.headers().authorization }); });
    await page.setViewportSize(viewport); await page.goto(publicPath);
    await expect(page.getByRole("heading", { level: 1, name: "커리큘럼" })).toBeVisible();
    const graph = page.getByLabel("커리큘럼 연결 보드");
    await expect(graph.locator("[data-node]")).toHaveCount(11); await expect(graph.locator("[data-edge]")).toHaveCount(11);
    await expect(page.getByRole("heading", { name: "로그인", exact: true })).toHaveCount(0);
    await expect(page.getByText(/미배치|지금 배우는 과정|샘플학생01/)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /시간표/ })).toHaveCount(0);
    await expect(graph.locator("[data-status]")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: reviewCapture(`492-curriculum/public-${viewport.width}.png`), fullPage: true, animations: "disabled" });
    const trigger = page.getByRole("button", { name: "Python AI Studio 1 자세히 보기", exact: true });
    await trigger.focus(); await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Python AI Studio 1", exact: true });
    await expect(dialog.getByRole("heading", { name: "레벨업 조건" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: /편집|시간표/ })).toHaveCount(0);
    await page.screenshot({ path: reviewCapture(`492-curriculum/public-detail-${viewport.width}.png`), animations: "disabled" });
    await page.keyboard.press("Escape"); await expect(trigger).toBeFocused();
    await page.reload(); await expect(graph.locator("[data-node]")).toHaveCount(11); await expect(page).toHaveURL(new RegExp(publicPath + "$"));
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every(call => call.path === "/api/v1/public/campuses/1/curriculum" && call.method === "GET" && call.authorization === undefined)).toBe(true);
  });
}

test("공개 미게시·조회 실패·재시도를 구분하고 임의 학생·편집 query를 무시한다", async ({ page }) => {
  const calls: string[] = []; page.on("request", r => { if (new URL(r.url()).pathname.startsWith("/api/")) calls.push(new URL(r.url()).pathname); });
  await installCurriculumBoardMock(page, { unpublished: true }); await page.goto(publicPath + "?student=4&edit=1&node=pas1");
  await expect(page.getByRole("heading", { name: "커리큘럼을 준비하고 있어요" })).toBeVisible();
  await installCurriculumBoardMock(page, { failPublished: true }); await page.reload();
  await expect(page.getByRole("alert")).toContainText("커리큘럼을 불러오지 못했어요"); await expect(page.getByText("아직 공개된 커리큘럼이 없습니다.", { exact: false })).toHaveCount(0);
  await installCurriculumBoardMock(page); await page.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(page.getByRole("dialog", { name: "Python AI Studio 1", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /초안 저장|과정 편집|게시/, exact: true })).toHaveCount(0);
  expect(calls.every(path => path === "/api/v1/public/campuses/1/curriculum")).toBe(true);
});

test("관리자는 게시 전 공개 주소를 열고 복사할 수 있으며 게시 조건을 확인한다", async ({ page, context }) => {
  await installCurriculumBoardMock(page, { unpublished: true }); await page.goto("/curriculum"); await loginAs(page, "관리자");
  const share = page.getByRole("region", { name: "부모님용 공개 커리큘럼" });
  await expect(share).toContainText("초안을 저장하고 게시하면");
  const link = share.getByRole("link", { name: "공개 페이지 열기" }); await expect(link).toHaveAttribute("href", publicPath); await expect(link).toHaveAttribute("target", "_blank");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await share.getByRole("button", { name: "주소 복사" }).click(); await expect(share.getByRole("status")).toHaveText("공개 페이지 주소를 복사했습니다.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL(publicPath, page.url()).href);
  await expect(share.getByRole("textbox", { name: "공개 페이지 주소" })).toHaveCount(0);
  await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error("denied"); }; });
  await share.getByRole("button", { name: "주소 복사" }).click();
  await expect(share.getByRole("textbox", { name: "공개 페이지 주소" })).toHaveValue(new URL(publicPath, page.url()).href);
});
