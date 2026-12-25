import type { Page } from "@playwright/test";
import { expect, loginWithCredentials, test } from "./support/core-flow-fixture";
import { reviewCapture } from "./support/review-capture";

const lessonsModule = /\/(?:src\/pages\/lessons\/LessonsPage\.tsx|assets\/LessonsPage-[^/]+\.js)(?:\?|$)/;
const testingModule = /\/(?:src\/pages\/testing\/AssessmentAuthoringPage\.tsx|assets\/AssessmentAuthoringPage-[^/]+\.js)(?:\?|$)/;

for (const failure of ["404", "ChunkLoadError"]) {
  test(`${failure} 청크 실패도 내부 오류 없이 안내한다`, async ({ page }) => {
    await page.route(lessonsModule, route => route.fulfill(failure === "404"
      ? { status: 404, contentType: "text/plain", body: "Not found" }
      : { status: 200, contentType: "application/javascript", body: 'throw Object.assign(new Error("Loading chunk failed"), { name: "ChunkLoadError" });' }));
    await page.goto("/lessons");
    await loginWithCredentials(page, "admin");
    await expect(page.getByRole("heading", { name: "화면을 불러오지 못했어요" })).toBeVisible();
    await expect(page.getByText("Unexpected Application Error!")).toHaveCount(0);
  });
}

test("화면 파일 요청이 한 번 실패해도 다시 받아 안내 없이 화면을 연다", async ({ page }) => {
  let requests = 0;
  // A busy server can drop one module request; the lazy page retries it once.
  // Production builds first request the chunk through <link rel="modulepreload">, then import() it.
  const dropped = process.env.PLAYWRIGHT_PREVIEW ? 2 : 1;
  await page.route(lessonsModule, route => ++requests <= dropped ? route.abort("connectionreset") : route.continue());
  await page.clock.install();
  await page.goto("/lessons");
  await loginWithCredentials(page, "admin");
  await expect(page.getByTestId("lesson-library")).toBeVisible();
  // Production builds also report the first failure as vite:preloadError; run past its notice delay.
  await page.clock.runFor(1_000);
  await expect(page.getByRole("heading", { name: "화면을 불러오지 못했어요" })).toHaveCount(0);
  expect(requests).toBe(dropped + 1);
});

test("편집 중 동적 import 실패의 새로고침은 미저장 입력을 보호한다", async ({ page }) => {
  await page.goto("/testing");
  await loginWithCredentials(page, "admin");
  await page.getByRole("button", { name: "테스트 만들기", exact: true }).click();
  await page.getByLabel("테스트명", { exact: true }).fill("보호할 초안");
  // Exercise Vite's production import-failure event without unmounting the editor.
  await page.evaluate(() => {
    const event = Object.assign(new Event("vite:preloadError"), { payload: new TypeError("Failed to fetch dynamically imported module") });
    window.dispatchEvent(event);
  });
  await page.getByRole("button", { name: "새로고침", exact: true }).click();
  const guard = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
  await expect(guard).toBeVisible();
  await guard.getByRole("button", { name: "계속 작성", exact: true }).click();
  await expect(page.getByLabel("테스트명", { exact: true })).toHaveValue("보호할 초안");
  await page.getByRole("button", { name: "새로고침", exact: true }).click();
  const nativeDialogs: string[] = [];
  page.on("dialog", async dialog => { nativeDialogs.push(dialog.type()); await dialog.accept(); });
  await guard.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(page.getByRole("heading", { name: "화면을 불러오지 못했어요" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "테스트 만들기", exact: true })).toBeVisible();
  expect(nativeDialogs).toEqual([]);
});

async function staleModule(page: Page, pattern: RegExp) {
  // A removed production chunk currently receives the SPA document with HTTP 200.
  await page.route(pattern, route => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><html><body>new build</body></html>" }));
}

test("최초 앱 청크 실패도 Router 오류 대신 안내하고 복구한다", async ({ page }) => {
  const appModule = /\/(?:src\/app\/App\.tsx|assets\/App-[^/]+\.js)(?:\?|$)/;
  await staleModule(page, appModule);
  await page.goto("/lessons");
  await expect(page.getByRole("heading", { name: "화면을 불러오지 못했어요" })).toBeVisible();
  await expect(page.getByText("Unexpected Application Error!")).toHaveCount(0);
  await page.unroute(appModule);
  await page.getByRole("button", { name: "새로고침", exact: true }).click();
  await loginWithCredentials(page, "admin");
  await expect(page.getByTestId("lesson-library")).toBeVisible();
});

test("재시도 기록 저장이 차단되어도 수동 복구한다", async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "campus:page-load-retry") throw new DOMException("Denied", "SecurityError");
      original.call(this, key, value);
    };
  });
  await staleModule(page, lessonsModule);
  await page.goto("/lessons");
  await loginWithCredentials(page, "admin");
  await expect(page.getByRole("heading", { name: "화면을 불러오지 못했어요" })).toBeVisible();
  await page.unroute(lessonsModule);
  await page.getByRole("button", { name: "새로고침", exact: true }).click();
  await expect(page.getByTestId("lesson-library")).toBeVisible();
});

for (const width of [1280, 768, 390]) {
  for (const { route, pattern } of [{ route: "/lessons", pattern: lessonsModule }, { route: "/testing", pattern: testingModule }]) {
    test(`${width}px ${route} 파일 로드 실패는 안내하고 새로고침으로 같은 주소를 복구한다`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
      await staleModule(page, pattern);
      await page.goto(`${route}?from=reload-check`);
      await loginWithCredentials(page, "admin");
      const title = page.getByRole("heading", { name: "화면을 불러오지 못했어요", exact: true });
      await expect(title).toBeVisible();
      await expect(title).toBeFocused();
      await expect(page.getByText("Unexpected Application Error!", { exact: true })).toHaveCount(0);
      const notice = page.getByRole("alert").filter({ has: title });
      const box = (await notice.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      await expect(notice.getByRole("button")).toHaveCount(2);
      await expect(notice.getByRole("link")).toHaveCount(0);
      for (const control of [notice.getByRole("button", { name: "새로고침" }), notice.getByRole("button", { name: "오류 정보 복사" })]) {
        expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      if (route === "/lessons") await page.screenshot({ path: reviewCapture(`419-page-load/${width}.png`) });
      await page.unroute(pattern);
      await notice.getByRole("button", { name: "새로고침" }).click();
      await expect(page).toHaveURL(new RegExp(`${route}\\?from=reload-check$`));
      await expect(title).toHaveCount(0);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      if (route === "/lessons") await expect(page.getByTestId("lesson-library")).toBeVisible();
      else await expect(page.getByRole("button", { name: "테스트 만들기", exact: true })).toBeVisible();
    });
  }
}

test("파일이 계속 없어도 자동 새로고침 없이 지속 실패 안내와 메뉴 이동을 유지한다", async ({ page }) => {
  let documents = 0;
  page.on("request", request => { if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents++; });
  await staleModule(page, lessonsModule);
  await page.goto("/lessons");
  await loginWithCredentials(page, "admin");
  const title = page.getByRole("heading", { name: "화면을 불러오지 못했어요", exact: true });
  await expect(title).toBeVisible();
  await page.clock.install();
  await page.clock.fastForward(60_000);
  expect(documents).toBe(1);
  await page.getByRole("button", { name: "새로고침", exact: true }).click();
  await expect(title).toBeVisible();
  await expect.poll(() => documents).toBe(2);
  await expect(page.getByText("새로고침한 뒤에도 화면을 불러오지 못했어요.", { exact: false })).toBeVisible();
  await page.clock.fastForward(60_000);
  expect(documents).toBe(2);
  await page.getByRole("link", { name: "대시보드", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(title).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "대시보드" })).toBeVisible();
});

test("작은 화면에서 글자를 확대해도 복구 안내와 키보드 동작을 사용할 수 있다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await staleModule(page, lessonsModule);
  await page.goto("/lessons");
  await loginWithCredentials(page, "admin");
  const title = page.getByRole("heading", { name: "화면을 불러오지 못했어요", exact: true });
  await expect(title).toBeFocused();
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  const notice = page.getByRole("alert").filter({ has: title });
  expect(await notice.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  const reload = notice.getByRole("button", { name: "새로고침", exact: true });
  const [titleBox, textBox, reloadBox] = await Promise.all([title.boundingBox(), notice.locator("p").boundingBox(), reload.boundingBox()]);
  expect(titleBox!.y + titleBox!.height).toBeLessThanOrEqual(textBox!.y);
  expect(textBox!.y + textBox!.height).toBeLessThanOrEqual(reloadBox!.y);
  await page.keyboard.press("Tab");
  await expect(reload).toBeFocused();
});

test("편집 중인 진단 테스트는 오류 화면으로 이동하기 전에 변경 내용 확인을 유지한다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await staleModule(page, lessonsModule);
  await page.goto("/testing");
  await loginWithCredentials(page, "admin");
  await page.getByRole("button", { name: "테스트 만들기", exact: true }).click();
  await page.getByLabel("테스트명", { exact: true }).fill("저장하지 않은 진단 테스트");
  await page.getByRole("link", { name: "교안/자료", exact: true }).click();
  const guard = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
  await expect(guard).toBeVisible();
  await guard.getByRole("button", { name: "계속 작성", exact: true }).click();
  await expect(page.getByLabel("테스트명", { exact: true })).toHaveValue("저장하지 않은 진단 테스트");
  await page.getByRole("link", { name: "교안/자료", exact: true }).click();
  await guard.getByRole("button", { name: "이동하기", exact: true }).click();
  await expect(page.getByRole("heading", { name: "화면을 불러오지 못했어요", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/lessons$/);
});

const retryStorageKey = "campus:page-load-retry";

test("정상 청크 로드 후 같은 경로의 재시도 기록을 지우고 다음 실패는 첫 안내를 보여준다", async ({ page }) => {
  await staleModule(page, lessonsModule);
  await page.goto("/lessons");
  await loginWithCredentials(page, "admin");
  await expect(page.getByRole("heading", { name: "화면을 불러오지 못했어요" })).toBeVisible();
  await page.getByRole("button", { name: "새로고침", exact: true }).click();
  await expect(page.getByText("새로고침한 뒤에도 화면을 불러오지 못했어요.", { exact: false })).toBeVisible();
  expect(await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!).path, retryStorageKey)).toBe("/lessons");
  await page.unroute(lessonsModule);
  await page.getByRole("button", { name: "새로고침", exact: true }).click();
  await expect(page.getByTestId("lesson-library")).toBeVisible();
  await expect.poll(() => page.evaluate(key => sessionStorage.getItem(key), retryStorageKey)).toBeNull();
  await staleModule(page, lessonsModule);
  await page.reload();
  await expect(page.getByText("새 버전이 배포되었거나 연결이 잠시 끊겼을 수 있어요.", { exact: false })).toBeVisible();
});

test("다른 경로의 정상 로드는 실패 경로의 재시도 기록을 보존한다", async ({ page }) => {
  await page.goto("/testing");
  await loginWithCredentials(page, "admin");
  await page.evaluate(key => sessionStorage.setItem(key, JSON.stringify({ path: "/lessons", at: Date.now() })), retryStorageKey);
  await page.reload();
  await expect(page.getByRole("button", { name: "테스트 만들기", exact: true })).toBeVisible();
  expect(await page.evaluate(key => JSON.parse(sessionStorage.getItem(key)!).path, retryStorageKey)).toBe("/lessons");
});

test("기록 삭제가 차단되어도 정상 페이지를 표시한다", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("campus:page-load-retry", JSON.stringify({ path: "/lessons", at: Date.now() }));
    const removeItem = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (key) {
      if (key === "campus:page-load-retry") throw new DOMException("Denied", "SecurityError");
      return removeItem.call(this, key);
    };
  });
  await page.goto("/lessons");
  await loginWithCredentials(page, "admin");
  await expect(page.getByTestId("lesson-library")).toBeVisible();
  await expect(page.getByRole("heading", { name: "화면을 표시하지 못했어요" })).toHaveCount(0);
});
