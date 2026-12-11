import type { Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

async function selectAll(page: Page) {
  await expect(page.getByRole("region", { name: "챕터 목차", exact: true }).getByRole("checkbox").first()).toBeVisible();
  for (const checkbox of await page.getByRole("region", { name: "챕터 목차", exact: true }).getByRole("checkbox").all()) await checkbox.check();
}
async function deleteFirst(page: Page) {
  await page.getByRole("button", { name: /객체지향.*더보기/ }).click();
  await page.getByRole("menuitem", { name: "삭제", exact: true }).click();
}

test("챕터 삭제 취소·성공과 빈 교안 삭제가 새로고침에도 유지된다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { includeSecondLessonChapter: true, capabilities: ["MATERIALS_EDIT"] });
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "Young 강사");
  const remove = page.getByRole("button", { name: /객체지향.*더보기/ });
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await expect(page.getByRole("button", { name: "교안 삭제", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "목차", exact: true }).click();
  await deleteFirst(page);
  const dialog = page.getByRole("dialog", { name: "챕터를 삭제할까요?" });
  await expect(dialog).toContainText("4개 페이지와 첨부 자료");
  await expect(dialog.getByRole("button", { name: "취소", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  expect(mock.getLessonDeletions()).toHaveLength(0);
  await expect(remove).toBeFocused();
  await deleteFirst(page); await dialog.getByRole("button", { name: "챕터 삭제", exact: true }).click();
  await expect(remove).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /챕터 1개/ })).toBeFocused();
  await page.reload();
  await expect(remove).toHaveCount(0);
  await page.getByRole("button", { name: "반복문 프로젝트 더보기", exact: true }).click();
  await page.getByRole("menuitem", { name: "삭제", exact: true }).click();
  await dialog.getByRole("button", { name: "챕터 삭제", exact: true }).click();
  await expect(page.getByText("아직 챕터가 없습니다. 챕터를 추가해 목차를 구성해 주세요.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await page.getByLabel("교안 제목", { exact: true }).fill("저장하지 않은 제목");
  await page.getByRole("button", { name: "교안 삭제", exact: true }).click();
  const collectionDialog = page.getByRole("dialog", { name: "교안을 삭제할까요?" });
  await expect(collectionDialog).toContainText("저장하지 않은 제목과 설명도 사라집니다.");
  await collectionDialog.getByRole("button", { name: "교안 삭제", exact: true }).click();
  await expect(page).toHaveURL(/\/lessons$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: /파이썬 기초 학습 순서/ })).toHaveCount(0);
  expect(mock.getLessonDeletions().map(url => new URL(url).search)).toEqual(["?version=2&lessonVersion=3", "?version=3&lessonVersion=1", "?version=4"]);
});

test("삭제 실패와 지연 중에도 챕터를 보존하고 한 번만 재시도한다", async ({ page }) => {
  let attempts = 0; let release: (() => void) | undefined;
  await page.route("**/api/v1/lesson-collections/601/chapters/201?*", async route => {
    attempts++;
    if (attempts === 1) return route.fulfill({ status: 500, json: {} });
    await new Promise<void>(resolve => { release = resolve; });
    await route.fallback();
  });
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  const remove = page.getByRole("button", { name: /객체지향.*더보기/ });
  await deleteFirst(page); await page.getByRole("dialog").getByRole("button", { name: "챕터 삭제", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveCount(1);
  await expect(remove).toBeEnabled();
  await page.getByRole("button", { name: "알림 닫기", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await deleteFirst(page); await page.getByRole("dialog").getByRole("button", { name: "챕터 삭제", exact: true }).click();
  await expect(remove).toBeDisabled();
  await expect(page.getByRole("button", { name: "챕터 추가", exact: true })).toBeDisabled();
  expect(attempts).toBe(2); release?.();
  await expect(remove).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("빈 교안 삭제 실패 후 목록을 유지하고 재시도한다", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/v1/lesson-collections/601?*", route => route.request().method() === "DELETE" && attempts++ === 0 ? route.fulfill({ status: 500, json: {} }) : route.fallback());
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  await deleteFirst(page);
  await page.getByRole("dialog").getByRole("button", { name: "챕터 삭제", exact: true }).click();
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  for (const succeeds of [false, true]) {
    await page.getByRole("button", { name: "교안 삭제", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "교안 삭제", exact: true }).click();
    if (!succeeds) {
      await expect(page.getByRole("alert")).toHaveCount(1);
      await expect(page.getByRole("region", { name: "교안 관리", exact: true })).toBeVisible();
    }
  }
  await expect(page).toHaveURL(/\/lessons$/);
});

test("작성 상태를 선택한 챕터에만 적용하고 부분 실패는 선택과 재시도 대상으로 남긴다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  const first = page.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: /객체지향.*선택/ }) });
  const second = page.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: "반복문 프로젝트 선택", exact: true }) });
  await first.getByRole("checkbox").check();
  await page.getByRole("button", { name: "공개에 포함", exact: true }).click();
  await expect(first.getByText("초안", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "교안 관리", exact: true }).getByText(/개 선택됨/)).toHaveCount(0);
  await selectAll(page);
  let attempts = 0;
  await page.route("**/api/v1/lessons/202", route => attempts++ === 0 ? route.fulfill({ status: 500, json: {} }) : route.fallback());
  await page.getByRole("button", { name: "초안으로", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveCount(1);
  await expect(page.getByRole("alert")).toContainText("1개 반영 · 1개 미완료");
  await expect(first.getByText("초안", { exact: true })).toBeVisible(); await expect(second.getByText("초안", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: /객체지향.*선택/ })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: "반복문 프로젝트 선택", exact: true })).toBeChecked();
  expect(mock.getLessonMutations()).toHaveLength(2);
  await page.getByRole("button", { name: "초안으로", exact: true }).click();
  await expect(second.getByText("초안", { exact: true })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(mock.getLessonMutations()).toHaveLength(3);
  expect(attempts).toBe(2);
  await expect(page.getByRole("region", { name: "교안 관리", exact: true }).getByText(/개 선택됨/)).toHaveCount(0);
  await page.reload();
  await expect(first.getByText("초안", { exact: true })).toBeVisible(); await expect(second.getByText("초안", { exact: true })).toBeVisible();
  await page.getByRole("checkbox", { name: /객체지향.*선택/ }).check();
  await page.getByRole("button", { name: "공개에 포함", exact: true }).click();
  await expect(first.getByText("초안", { exact: true })).toHaveCount(0); await expect(second.getByText("초안", { exact: true })).toBeVisible();
});

test("교안 삭제 완료 응답이 늦어도 이동한 화면에 머문다", async ({ page }) => {
  let release: (() => void) | undefined;
  await page.route("**/api/v1/lesson-collections/601?*", async route => {
    if (route.request().method() !== "DELETE") return route.fallback();
    await new Promise<void>(resolve => { release = resolve; }); await route.fallback();
  });
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  await deleteFirst(page);
  await page.getByRole("dialog").getByRole("button", { name: "챕터 삭제", exact: true }).click();
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await page.getByRole("button", { name: "교안 삭제", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "교안 삭제", exact: true }).click();
  await expect.poll(() => Boolean(release)).toBe(true);
  await page.getByRole("link", { name: "시간표", exact: true }).click();
  await expect(page).toHaveURL(/\/schedule/);
  const response = page.waitForResponse(item => item.request().method() === "DELETE" && item.url().includes("/lesson-collections/601?"));
  release?.(); await response;
  await expect(page.getByRole("heading", { name: "학기별 시간표", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/schedule/);
  await expect(page.getByText("교안을 삭제했습니다.", { exact: true })).toHaveCount(0);
});

test("같은 작성 상태는 요청하지 않고 전체 공개 설정은 유지한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await page.getByRole("button", { name: "교안 비공개로 전환" }).click();
  await page.getByRole("button", { name: "목차", exact: true }).click();
  await selectAll(page);
  await page.getByRole("button", { name: "공개에 포함", exact: true }).click();
  await expect(page.getByText("2개 챕터의 작성 상태를 변경했습니다.", { exact: true })).toBeVisible();
  expect(mock.getLessonMutations()).toHaveLength(1);
  await expect(page.getByText("게시 전", { exact: true })).toBeVisible();
  await selectAll(page);
  await page.getByRole("button", { name: "공개에 포함", exact: true }).click();
  await expect(page.getByRole("region", { name: "교안 관리", exact: true }).getByText(/개 선택됨/)).toHaveCount(0);
  expect(mock.getLessonMutations()).toHaveLength(1);
});

test("한 챕터도 키보드 선택과 공통 도구로 변경하고 실패하면 선택을 유지한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  const first = page.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: /객체지향.*선택/ }) });
  const apply = page.getByRole("button", { name: "공개에 포함", exact: true });
  await expect(apply).toHaveCount(0);
  await first.getByRole("checkbox").focus(); await page.keyboard.press("Space");
  await expect(apply).toBeVisible();
  let failed = true;
  await page.route("**/api/v1/lessons/201", route => { if (failed) { failed = false; return route.fulfill({ status: 500, json: {} }); } return route.fallback(); });
  await apply.click(); await expect(page.getByRole("alert")).toBeVisible();
  await expect(first.getByRole("checkbox")).toBeChecked();
  await apply.click(); await expect(first.getByRole("checkbox")).not.toBeChecked();
  expect(mock.getLessonMutations()).toHaveLength(1);
});

test("삭제 버전 충돌은 최신 목록을 불러온 뒤 다시 확인받는다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { lessonDeletionConflictOnce: true });
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  const remove = page.getByRole("button", { name: /객체지향.*더보기/ });
  await deleteFirst(page); await page.getByRole("dialog").getByRole("button", { name: "챕터 삭제", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("최신 내용을 확인");
  expect(mock.getLessonDeletions()).toHaveLength(0);
  await expect(remove).toBeEnabled();
  await deleteFirst(page); await page.getByRole("dialog").getByRole("button", { name: "챕터 삭제", exact: true }).click();
  await expect(remove).toHaveCount(0);
  expect(new URL(mock.getLessonDeletions()[0]).search).toBe("?version=3&lessonVersion=4");
});

test("일괄 변경 중 화면을 떠나면 남은 챕터 요청을 시작하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  const first = page.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: /객체지향.*선택/ }) });
  await first.getByRole("checkbox").check();
  await page.getByRole("button", { name: "공개에 포함", exact: true }).click();
  await expect(first.getByText("초안", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "교안 관리", exact: true }).getByText(/개 선택됨/)).toHaveCount(0);
  await selectAll(page);
  let release: (() => void) | undefined; let secondRequests = 0;
  await page.route("**/api/v1/lessons/201", async route => { await new Promise<void>(resolve => { release = resolve; }); await route.fallback(); });
  await page.route("**/api/v1/lessons/202", async route => { secondRequests++; await route.fallback(); });
  await page.getByRole("button", { name: "초안으로", exact: true }).click();
  await expect(page.getByRole("button", { name: "초안으로", exact: true })).toBeDisabled();
  await expect.poll(() => Boolean(release)).toBe(true);
  await page.getByRole("link", { name: "시간표", exact: true }).click();
  await expect(page).toHaveURL(/\/schedule/);
  const response = page.waitForResponse(item => item.url().endsWith("/lessons/201") && item.request().method() === "PUT");
  release?.(); await response;
  await page.getByRole("link", { name: "교안/자료", exact: true }).click();
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  const untouched = page.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: "반복문 프로젝트 선택", exact: true }) });
  await expect(untouched).toBeVisible(); await expect(untouched.getByText("초안", { exact: true })).toHaveCount(0);
  expect(secondRequests).toBe(0);
});

for (const width of [1280, 768, 390]) test(`${width}px 선택 도구와 삭제 확인의 정렬·넘침을 확인한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  await selectAll(page);
  const chapter = page.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: /객체지향.*선택/ }) });
  const title = await chapter.getByRole("button", { name: /챕터 열기$/ }).boundingBox();
  const status = await chapter.getByText("초안", { exact: true }).boundingBox();
  const more = await chapter.getByRole("button", { name: /더보기$/ }).boundingBox();
  const checkbox = await chapter.getByRole("checkbox").boundingBox();
  expect(title!.x + title!.width).toBeLessThanOrEqual(status!.x);
  expect(status!.x + status!.width).toBeLessThanOrEqual(more!.x);
  for (const box of [title, status, checkbox]) expect(Math.abs(box!.y + box!.height / 2 - (more!.y + more!.height / 2))).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `.impeccable/review/312-management-${width}.png`, fullPage: true });
  await deleteFirst(page);
  const dialog = page.getByRole("dialog");
  await dialog.evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)));
  const box = await dialog.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  await page.screenshot({ path: `.impeccable/review/312-delete-${width}.png`, fullPage: true });
});
