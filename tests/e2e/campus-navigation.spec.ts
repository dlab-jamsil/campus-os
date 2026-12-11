import { expect, loginAs, test } from "./support/core-flow-fixture";

test("키보드로 주 메뉴를 건너뛰고 페이지 링크와 뒤로가기를 사용한다", async ({ page }) => {
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const main = page.getByRole("main");
  const skip = page.getByRole("link", { name: "본문 바로가기" });
  await expect(main).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(skip).not.toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(main).toBeFocused();
  await expect(page).toHaveURL(/\/dashboard$/);

  const nav = page.getByRole("navigation", { name: "페이지 탐색" });
  const students = nav.getByRole("link", { name: "재원생 관리" });
  await expect(students).toHaveAttribute("href", "/students");
  // 새 탭의 첫 문서 응답과 원래 탭의 URL로 가운데 클릭 동작을 확인한다.
  const [destination] = await Promise.all([
    page.context().waitForEvent("response", response =>
      response.request().isNavigationRequest() && new URL(response.url()).pathname === "/students"),
    students.click({ button: "middle" }),
  ]);
  expect(destination.ok()).toBe(true);
  expect(await destination.request().headerValue("sec-fetch-dest")).toBe("document");
  await expect(page).toHaveURL(/\/dashboard$/);
  await students.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "재원생 목록" })).toBeFocused();
  await expect(students).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(nav.getByRole("link", { name: "대시보드" })).toHaveAttribute("aria-current", "page");
});

for (const width of [390, 768]) test(`${width}px 메뉴를 Escape로 닫으면 열기 버튼으로 돌아간다`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  await page.goto("/dashboard");
  await loginAs(page, "관리자");
  const toggle = page.getByRole("button", { name: "메뉴 열기" });
  await toggle.click();
  const current = page.getByRole("link", { name: "대시보드" });
  await current.focus();
  expect((await current.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(current).toBeHidden();
  await toggle.click();
  await current.click();
  await expect(toggle).toBeFocused();
});

test("학생이 교안 탐색을 건너뛰고 현재 페이지 제목을 읽는다", async ({ page }) => {
  await page.goto("/lessons?collection=601&chapter=201&page=402");
  await loginAs(page, "샘플학생01");
  const skip = page.getByRole("link", { name: "본문 바로가기" });
  const title = page.getByRole("heading", { level: 1, name: /생성자와 self/ });
  await expect(title).toBeVisible();
  await expect(page.getByRole("main")).toHaveCount(1);
  await skip.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#classroom-content")).toBeFocused();
  await expect(page).toHaveURL(/page=402$/);
});

for (const { width, height, maxHeader, titleSize } of [
  { width: 1280, height: 720, maxHeader: 66, titleSize: 24 },
  { width: 768, height: 1024, maxHeader: 58, titleSize: 20 },
  { width: 390, height: 844, maxHeader: 58, titleSize: 20 },
]) test(`${width}px 페이지 제목 영역은 낮게 유지하고 제목과 알림을 겹치지 않는다`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await page.goto("/students");
  await loginAs(page, "관리자");
  const title = page.getByRole("heading", { level: 1, name: "재원생 목록" });
  const bell = page.getByRole("button", { name: "알림" });
  await expect(title).toBeVisible();
  // The header appears before Suspense replaces the loading skeleton with the page.
  await expect(page.getByRole("textbox", { name: "학생 검색", exact: true })).toBeVisible();
  const header = title.locator("xpath=ancestor::header[1]");
  expect((await header.boundingBox())!.height).toBeLessThanOrEqual(maxHeader);
  expect(await title.evaluate(node => Number.parseFloat(getComputedStyle(node).fontSize))).toBe(titleSize);
  const [titleBox, bellBox] = [await title.boundingBox(), await bell.boundingBox()];
  expect(titleBox!.x + titleBox!.width).toBeLessThanOrEqual(bellBox!.x);
  // 첫 화면에서 탐색 상단과 제목 영역이 본문을 과하게 밀어내지 않는다.
  const content = page.getByRole("main").locator(":scope > :not(header)").first();
  expect((await content.boundingBox())!.y).toBeLessThanOrEqual(width < 900 ? 140 : 96);
  if (width >= 900) {
    const roles = page.locator('[aria-label="개발용 역할 미리보기"]').getByRole("button");
    await expect(roles).toHaveCount(4);
    for (const role of await roles.all()) {
      expect((await role.boundingBox())!.height).toBeLessThanOrEqual(34);
      expect(await role.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    }
  }
});
