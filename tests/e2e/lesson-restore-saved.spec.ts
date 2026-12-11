import { pageTool } from "./support/lesson-authoring";
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";

const url = "/lessons?collection=601&chapter=201&page=402";
const actionName = "저장된 내용으로 되돌리기";
const fixture = () => JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
const draftKey = (page: Page) => page.evaluate(() => Object.keys(localStorage).find(key => key.startsWith("lesson-draft:v1:") && key.endsWith(":201"))!);
async function openEditor(page: Page) {
  await page.goto(url); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
}
async function failDraft(page: Page) {
  await page.route(/\/api\/v1\/lessons\/201(?:\/units\/\d+)?$/, route => route.request().method() === "PUT" ? route.fulfill({ status: 503, json: {} }) : route.fallback());
  await openEditor(page);
  await expect(page.getByRole("button", { name: actionName, exact: true })).toHaveCount(0);
  await page.getByLabel("페이지 제목", { exact: true }).fill("버릴 미저장 제목");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("button", { name: actionName, exact: true })).toBeEnabled();
  return draftKey(page);
}
async function openRestore(page: Page) {
  await page.getByRole("button", { name: "저장 오류 확인", exact: true }).click();
  await page.getByRole("button", { name: actionName, exact: true }).click();
  return page.getByRole("dialog", { name: "저장된 내용으로 되돌릴까요?", exact: true });
}

test("같은 페이지 충돌로 남은 초안을 버리고 최신 서버 내용에서 다시 저장한다", async ({ page }) => {
  let saved = fixture(); let allowSave = false; let writes = 0; let reads = 0;
  await page.route("**/api/v1/lessons/201", route => { reads++; return route.fulfill({ json: saved }); });
  await page.route("**/api/v1/lessons/201/units/*", route => {
    writes++;
    if (!allowSave) return route.fulfill({ status: 409, json: { code: "LESSON_VERSION_CONFLICT", message: "다른 곳에서 수정되었습니다." } });
    const body = route.request().postDataJSON(); expect(body.version).toBe(saved.version);
    saved = { ...saved, version: saved.version + 1, units: saved.units.map((unit: { id: number }) => unit.id === body.unit.id ? { ...unit, ...body.unit } : unit) };
    return route.fulfill({ json: saved });
  });
  await openEditor(page);
  saved = { ...saved, version: saved.version + 2, title: "서버의 최신 챕터", units: saved.units.map((unit: { id: number }) => unit.id === 402 ? { ...unit, title: "서버의 최신 페이지" } : unit) };
  await page.getByLabel("페이지 제목", { exact: true }).fill("내 미저장 페이지");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("button", { name: actionName, exact: true })).toBeVisible();
  const key = await draftKey(page);
  await page.evaluate(() => { localStorage.setItem("lesson-draft:v1:other-user:201", "다른 계정"); localStorage.setItem("lesson-draft:v1:other-chapter:202", "다른 챕터"); });
  const dialog = await openRestore(page);
  await expect(dialog).toContainText("모든 페이지");
  await expect(dialog.getByRole("button", { name: "취소", exact: true })).toBeFocused();
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("내 미저장 페이지");
  await expect(page.getByRole("button", { name: "저장 오류 확인", exact: true })).toBeFocused();
  expect(reads).toBe(1);
  const confirmation = await openRestore(page);
  await confirmation.getByRole("button", { name: "되돌리기", exact: true }).click();
  await expect(page.getByText("저장된 내용으로 되돌렸습니다.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("서버의 최신 페이지");
  await expect(page).toHaveURL(/page=402/);
  await expect(page.getByRole("button", { name: actionName, exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "저장", exact: true })).toBeFocused();
  expect(writes).toBe(1); expect(reads).toBe(2);
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBeNull();
  expect(await page.evaluate(() => [localStorage.getItem("lesson-draft:v1:other-user:201"), localStorage.getItem("lesson-draft:v1:other-chapter:202")])).toEqual(["다른 계정", "다른 챕터"]);
  allowSave = true;
  await page.getByLabel("페이지 제목", { exact: true }).fill("복구 후 새로 저장");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  expect(saved.units[1].title).toBe("복구 후 새로 저장");
});

test("서버 조회나 초안 삭제 실패 시 원문을 유지하고 다시 되돌릴 수 있다", async ({ page }) => {
  const key = await failDraft(page);
  const before = await page.evaluate(key => localStorage.getItem(key), key);
  let failRead = true;
  await page.route("**/api/v1/lessons/201", route => route.request().method() === "GET" ? failRead ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: fixture() }) : route.fallback());
  await (await openRestore(page)).getByRole("button", { name: "되돌리기", exact: true }).click();
  await expect(page.getByRole("button", { name: actionName, exact: true })).toBeEnabled();
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("버릴 미저장 제목");
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(before);
  failRead = false;
  await page.evaluate(key => {
    const original = Storage.prototype.removeItem;
    sessionStorage.setItem("test-block-removal", "yes");
    Storage.prototype.removeItem = function(name: string) { if (name === key && sessionStorage.getItem("test-block-removal")) throw new Error("storage unavailable"); original.call(this, name); };
  }, key);
  await (await openRestore(page)).getByRole("button", { name: "되돌리기", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("미저장 내용을 지우지 못했습니다");
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(before);
  await page.evaluate(() => sessionStorage.removeItem("test-block-removal"));
  await (await openRestore(page)).getByRole("button", { name: "되돌리기", exact: true }).click();
  await expect(page.getByText("저장된 내용으로 되돌렸습니다.", { exact: true })).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBeNull();
});

test("손상된 복구 사본도 정리하고 자동 저장을 다시 사용할 수 있다", async ({ page }) => {
  const key = await failDraft(page);
  await page.evaluate(key => localStorage.setItem(key, "{}"), key);
  await page.reload(); await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("복구 사본을 읽지 못했습니다");
  await page.unroute(/\/api\/v1\/lessons\/201(?:\/units\/\d+)?$/);
  await (await openRestore(page)).getByRole("button", { name: "되돌리기", exact: true }).click();
  await expect(page.getByText("저장된 내용으로 되돌렸습니다.", { exact: true })).toBeVisible();
  await page.getByLabel("페이지 제목", { exact: true }).fill("자동 저장 재개 확인");
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), key)).toBeNull();
  await page.reload(); await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("자동 저장 재개 확인");
});

test("새 페이지를 버릴 때 유효한 페이지로 이동하고 늦은 조회는 떠난 화면의 초안을 지우지 않는다", async ({ page }) => {
  const key = await failDraft(page);
  await pageTool(page, "페이지 추가");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("button", { name: actionName, exact: true })).toBeEnabled();
  await (await openRestore(page)).getByRole("button", { name: "되돌리기", exact: true }).click();
  await expect(page).toHaveURL(/page=404/);
  await expect(page.getByRole("combobox", { name: "페이지 선택", exact: true }).locator("option")).toHaveCount(4);
  await page.getByLabel("페이지 제목", { exact: true }).fill("이동 후에도 보존할 초안");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("button", { name: actionName, exact: true })).toBeEnabled();
  let release!: () => void; const waiting = new Promise<void>(resolve => { release = resolve; });
  let reads = 0; let writes = 0;
  page.on("request", request => { if (request.method() === "PUT" && request.url().includes("/lessons/201")) writes++; });
  await page.route("**/api/v1/lessons/201", async route => { if (route.request().method() !== "GET") return route.fallback(); reads++; await waiting; await route.fulfill({ json: fixture() }); });
  const dialog = await openRestore(page);
  await page.waitForTimeout(1800); expect(writes).toBe(0);
  await dialog.getByRole("button", { name: "되돌리기", exact: true }).click();
  await expect.poll(() => reads).toBe(1);
  await expect(page.locator('article[data-view]')).toHaveAttribute("inert", "");
  await page.getByRole("button", { name: "강의 목차로 돌아가기", exact: true }).click();
  // A click can finish before React commits navigation. Deliver the late response only after leaving.
  await expect(page.locator('article[data-view]')).toHaveCount(0);
  const response = page.waitForResponse(response => response.request().method() === "GET" && response.url().endsWith("/api/v1/lessons/201"));
  release();
  await (await response).finished();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), key)).toContain("이동 후에도 보존할 초안");
});

for (const width of [1280, 768, 390]) test(`${width}px 오류에서만 되돌리기를 제공하며 편집 영역과 확인창을 유지한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await failDraft(page);
  const pane = page.getByRole("region", { name: "본문 스크롤 영역", exact: true });
  const before = await pane.boundingBox();
  await page.getByRole("button", { name: "알림 닫기", exact: true }).click();
  await expect(page.getByRole("button", { name: actionName, exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "저장 오류 확인", exact: true }).click();
  const action = page.getByRole("button", { name: actionName, exact: true });
  const box = await action.boundingBox(); expect(box!.height).toBeGreaterThanOrEqual(width === 390 ? 44 : 40);
  expect(Math.abs((await pane.boundingBox())!.height - before!.height)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: `.impeccable/review/lesson-restore-toast-${width}.png`, fullPage: true });
  await action.focus(); await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "저장된 내용으로 되돌릴까요?", exact: true });
  await expect(dialog).toBeVisible(); await expect(dialog.getByRole("button", { name: "취소", exact: true })).toBeFocused();
  const dialogBox = await dialog.boundingBox(); expect(dialogBox!.x).toBeGreaterThanOrEqual(0); expect(dialogBox!.x + dialogBox!.width).toBeLessThanOrEqual(width);
  await page.screenshot({ path: `.impeccable/review/lesson-restore-confirm-${width}.png`, fullPage: true });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("버릴 미저장 제목");
});
