import { openPaper, pageTool } from "./support/lesson-authoring";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("과정 보관은 확인 창에서 보관으로 안내하고 취소하면 요청하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/curriculum?view=catalog"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "Python C1 더보기", exact: true }).click();
  await page.getByRole("button", { name: "Python C1 보관", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "과정을 보관할까요?" });
  await expect(dialog.getByRole("button", { name: "보관", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "삭제", exact: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  expect(mock.getCurriculumMutations()).toHaveLength(0);
});

for (const width of [1280, 768, 390]) test(`${width}px 삭제 확인은 취소 초점과 저장 결과 안내를 유지한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  const trigger = page.getByRole("button", {name:"페이지 도구",exact:true});
  await pageTool(page, "페이지 삭제");
  const dialog = page.getByRole("dialog", { name: "페이지를 삭제할까요?" });
  const cancel = dialog.getByRole("button", { name: "취소", exact: true });
  await expect(cancel).toBeFocused();
  await expect(dialog).toHaveAccessibleDescription(/되돌릴 수 없습니다/);
  await page.screenshot({ path: `.impeccable/review/confirmation-${width}.png`, animations: "disabled" });
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width);
  expect(box.y).toBeGreaterThanOrEqual(0); expect(box.y + box.height).toBeLessThanOrEqual(width === 390 ? 844 : 720);
  await page.keyboard.press("Escape"); await expect(dialog).toHaveCount(0); await expect(trigger).toBeFocused();
  await expect(page.getByRole("combobox", { name: "페이지 선택", exact: true }).locator("option")).toHaveCount(4);
  expect(mock.getLessonMutations()).toHaveLength(0);
  await pageTool(page, "페이지 삭제"); await dialog.getByRole("button", { name: "페이지 삭제", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "페이지 선택", exact: true }).locator("option")).toHaveCount(3);
  await page.clock.install();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect.poll(() => mock.getLessonMutations().length).toBe(1);
  const notice = page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." });
  await expect(notice).toBeVisible(); await notice.hover(); await page.clock.fastForward(6000);
  await expect(notice).toBeVisible();
  await page.evaluate(() => { document.querySelectorAll("*").forEach(el => { if (el.scrollTop) el.scrollTop = 0; }); window.scrollTo(0, 0); });
  await page.screenshot({ path: `.impeccable/review/feedback-${width}.png`, animations: "disabled" });
  const close = page.getByRole("button", { name: "안내 닫기", exact: true });
  await close.focus(); await page.mouse.move(0, 0); await page.clock.fastForward(6000); await expect(notice).toBeVisible();
  await close.click(); await expect(notice).toHaveCount(0);
  await page.mouse.move(0, 0);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(notice).toBeVisible(); await page.clock.fastForward(4100); await expect(notice).toHaveCount(0);
});

test("동작 줄이기 설정은 확인창 애니메이션을 끄고 이동한 메뉴 제목으로 초점을 옮긴다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.evaluate(() => window.scrollTo(0, 600));
  await page.getByRole("complementary", { name: "주 메뉴" }).getByRole("link", { name: "교안/자료", exact: true }).click();
  await expect(page.getByRole("heading", { name: "교안/자료", exact: true })).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.getByRole("button", { name: "교안 만들기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "교안 만들기" });
  expect(await dialog.evaluate(el => getComputedStyle(el).animationName)).toBe("none");
  expect(await dialog.getByRole("button", { name: "취소", exact: true }).evaluate(el => getComputedStyle(el).transitionDuration)).toBe("0s");
});

test("확인 중 화면을 떠나면 뒤늦은 삭제 요청을 실행하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.getByRole("complementary", { name: "주 메뉴" }).getByRole("link", { name: "교안/자료", exact: true }).click();
  await page.evaluate(() => { history.pushState(null, "", "/lessons?collection=601&chapter=201&page=401"); dispatchEvent(new PopStateEvent("popstate")); });
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await pageTool(page, "페이지 삭제");
  await expect(page.getByRole("dialog", { name: "페이지를 삭제할까요?" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog", { name: "페이지를 삭제할까요?" })).toHaveCount(0);
  expect(mock.getLessonMutations()).toHaveLength(0);
});

test("계정을 바꾼 뒤 이전 계정의 저장 응답이 와도 알림을 표시하지 않는다", async ({ page }) => {
  let release!: () => void; let started = false;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/accounts/instructors/2/profile", async route => {
    if (route.request().method() === "PUT") { started = true; await gate; }
    await route.fallback();
  });
  await page.goto("/instructors"); await loginAs(page, "관리자");
  await page.getByRole("article", { name: "강사 목록" }).getByRole("button", { name: /Young.*young/ }).click();
  await page.getByRole("button", { name: "프로필 편집" }).click();
  await page.getByLabel("전화번호").fill("010-0000-8888");
  await page.getByRole("button", { name: "프로필 저장", exact: true }).click();
  await expect.poll(() => started).toBe(true);
  await page.getByRole("button", { name: /캠퍼스 관리자 관리자/ }).click();
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await loginAs(page, "샘플학생01");
  await expect(page.getByRole("heading", { name: "내 수업", exact: true })).toBeVisible();
  const response = page.waitForResponse(res => res.url().endsWith("/accounts/instructors/2/profile") && res.request().method() === "PUT");
  release(); await (await response).finished();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(page.getByText("Young 강사 프로필을 저장했습니다.", { exact: true })).toHaveCount(0);
});
