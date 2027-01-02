import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { reviewCapture } from "./support/review-capture";

for (const width of [1280, 768, 390]) test(`${width}px 삭제는 취소에 초점을 두고 이력 차단 후 항목을 유지한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  let deletes = 0;
  await page.route("**/api/v1/academic/courses/71/permanent", route => { deletes++; return route.fulfill({ status: 409, json: { code: "DELETE_HISTORY_EXISTS", blockingHistory: ["academic_classes"], message: "이력" } }); });
  await page.goto("/curriculum?view=catalog"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "Python C1 더보기", exact: true }).click();
  const remove = page.getByRole("button", { name: "Python C1 삭제", exact: true });
  await remove.click();
  const dialog = page.getByRole("dialog", { name: "Python C1 삭제", exact: true });
  await expect(dialog).toContainText("되돌릴 수 없습니다");
  await expect(dialog).toContainText("기록을 남기려면 보관을 사용하세요");
  await expect(dialog.getByRole("button", { name: "취소", exact: true })).toBeFocused();
  await dialog.evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)));
  const cancelBox = await dialog.getByRole("button", { name: "취소", exact: true }).boundingBox();
  const deleteBox = await dialog.getByRole("button", { name: "삭제", exact: true }).boundingBox();
  expect(deleteBox!.height).toBe(cancelBox!.height);
  expect(deleteBox!.height).toBe(width > 900 ? 40 : 44);
  expect(deleteBox!.y).toBe(cancelBox!.y);
  expect(deleteBox!.x).toBeGreaterThanOrEqual(cancelBox!.x + cancelBox!.width);
  const box = await dialog.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  expect(box!.y).toBeGreaterThanOrEqual(0); expect(box!.y + box!.height).toBeLessThanOrEqual(width === 390 ? 844 : 720);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: reviewCapture(`525/permanent-delete-${width}.png`) });
  await page.keyboard.press("Escape"); await expect(remove).toBeFocused(); expect(deletes).toBe(0);
  await remove.click(); await dialog.getByRole("button", { name: "삭제", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("반 때문에 삭제할 수 없습니다. 기록을 남기려면 보관해 주세요");
  expect(deletes).toBe(1); await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await expect(remove).toBeVisible();
});

test("학생 읽기 패널은 삭제 취소 후 프로필 진입을 유지한다", async ({ page }) => {
  let deletes = 0;
  page.on("request", request => { if (request.method() === "DELETE") deletes++; });
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("button", { name: "샘플학생01 학생 삭제", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "샘플학생01 삭제", exact: true });
  await expect(dialog).toContainText("이력이 하나라도 있으면 삭제할 수 없습니다");
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  expect(deletes).toBe(0);
  await page.getByRole("link", { name: "프로필", exact: true }).click();
  await expect(page).toHaveURL(/student=4&view=profile/);
  await expect(page.getByRole("tablist", { name: "학생 프로필 탭" })).toBeVisible();
});

test("삭제 성공 후 목록을 다시 읽고 삭제한 항목을 제거한다", async ({ page }) => {
  let deleted = false;
  await page.route("**/api/v1/academic/courses?*", route => deleted ? route.fulfill({ json: [] }) : route.fallback());
  await page.route("**/api/v1/academic/courses/71/permanent", route => { deleted = true; return route.fulfill({ status: 204 }); });
  await page.goto("/curriculum?view=catalog"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "Python C1 더보기", exact: true }).click();
  await page.getByRole("button", { name: "Python C1 삭제", exact: true }).click();
  await page.getByRole("dialog", { name: "Python C1 삭제", exact: true }).getByRole("button", { name: "삭제", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Python C1 삭제", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Python C1 삭제", exact: true })).toHaveCount(0);
});

test("교안 학습 이력 충돌은 기존 내용을 유지하고 보관을 안내한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.route("**/api/v1/lesson-collections/601?*", route => route.request().method() === "DELETE" ? route.fulfill({ status: 409, json: { code: "DELETE_HISTORY_EXISTS", blockingHistory: ["lesson_unit_progress", "lesson_question_answers"] } }) : route.fallback());
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await page.getByRole("button", { name: "교안 비공개로 전환", exact: true }).click();
  await page.getByRole("button", { name: "교안 삭제", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "교안 삭제", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("학습 진도, 문항 답변 때문에 삭제할 수 없습니다");
  await page.getByRole("button", { name: "목차", exact: true }).click();
  await expect(page.getByRole("button", { name: "반복문 프로젝트 챕터 열기", exact: true })).toBeVisible();
  expect(mock.getLessonDeletions()).toHaveLength(0);
});

test("편집 가능한 강사는 교안 삭제 권한을 유지한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { capabilities: ["MATERIALS_EDIT"] });
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "Young 강사");
  await expect(page.getByRole("button", { name: "교안 설정", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await expect(page.getByRole("button", { name: "교안 삭제", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "목차", exact: true }).click();
  await page.getByRole("button", { name: /더보기$/ }).first().click();
  await expect(page.getByRole("menuitem", { name: "삭제", exact: true })).toBeEnabled();
});
