import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

for (const width of [1280, 768, 390]) test(`${width}px 편집 강사가 비공개 교안과 공개 포함 챕터를 함께 삭제한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { includeSecondLessonChapter: true, capabilities: ["MATERIALS_EDIT"] });
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "Young 강사");
  const remove = page.getByRole("button", { name: "교안 삭제", exact: true });
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await expect(remove).toBeDisabled();
  await expect(page.getByText("교안을 비공개로 전환한 뒤 삭제할 수 있어요.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await page.getByRole("button", { name: "교안 비공개로 전환", exact: true }).click();
  await expect(remove).toBeEnabled();
  const chapter = page.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: "반복문 프로젝트 선택", exact: true }) });
  await page.getByRole("button", { name: "목차", exact: true }).click();
  // 공개에 포함한 챕터는 배지 없이 두고 초안만 배지로 표시합니다.
  await expect(chapter).toBeVisible();
  await expect(chapter.getByText("초안", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await remove.click();
  const dialog = page.getByRole("dialog", { name: "교안을 삭제할까요?" });
  await expect(dialog).toContainText("2개 챕터와 5개 페이지와 첨부 자료를 더 이상 열 수 없습니다. 학생의 학습 기록은 보존됩니다.");
  await expect(dialog.getByRole("button", { name: "취소", exact: true })).toBeFocused();
  await dialog.evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)));
  const box = await dialog.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  expect(box!.y).toBeGreaterThanOrEqual(0); expect(box!.y + box!.height).toBeLessThanOrEqual(width === 390 ? 844 : 720);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `/tmp/delete-audit/lesson-delete-${width}.png`, fullPage: false });
  await page.keyboard.press("Escape");
  await expect(remove).toBeFocused(); expect(mock.getLessonDeletions()).toHaveLength(0);
  await page.getByRole("button", { name: "목차", exact: true }).click();
  await expect(chapter).toBeVisible();
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await remove.click(); await dialog.getByRole("button", { name: "교안 삭제", exact: true }).click();
  await expect(page).toHaveURL(/\/lessons$/);
  await expect(page.getByRole("button", { name: /파이썬 기초 학습 순서/ })).toHaveCount(0);
  expect(mock.getLessonDeletions()).toHaveLength(1);
  expect(new URL(mock.getLessonDeletions()[0]).search).toBe("?version=3");
  expect(mock.getLessonMutations()).toHaveLength(0);
  await page.reload();
  await expect(page.getByRole("button", { name: /파이썬 기초 학습 순서/ })).toHaveCount(0);
});

test("교안을 삭제하면 과정 연결과 추가 목록도 갱신한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.goto("/curriculum?view=catalog"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "Python C1 수정" }).click();
  const courseDialog = page.getByRole("dialog", { name: "과정 수정" });
  await courseDialog.getByRole("link", { name: "교안 연결 관리에서 순서와 학생 공개 설정하기" }).click();
  await page.getByRole("button", { name: "교안 추가", exact: true }).click();
  const addDialog = page.getByRole("dialog", { name: "교안 연결 추가" });
  await addDialog.getByRole("checkbox", { name: /파이썬 기초/ }).check();
  await addDialog.getByRole("button", { name: "선택한 교안 추가" }).click();
  await expect(addDialog).toHaveCount(0);
  await page.getByRole("link", { name: "교안 목록 열기", exact: true }).click();
  await expect(page).toHaveURL(/\/lessons$/);
  await page.getByTestId("lesson-library").getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await page.getByRole("button", { name: "교안 비공개로 전환", exact: true }).click();
  await page.getByRole("button", { name: "교안 삭제", exact: true }).click();
  await page.getByRole("dialog", { name: "교안을 삭제할까요?" }).getByRole("button", { name: "교안 삭제", exact: true }).click();
  await expect(page).toHaveURL(/\/lessons$/);
  await page.getByRole("link", { name: "커리큘럼", exact: true }).click();
  await page.getByRole("link", { name: "기존 과정·로드맵 설정" }).click();
  await page.getByRole("button", { name: "Python C1 수정" }).click();
  await courseDialog.getByRole("link", { name: "교안 연결 관리에서 순서와 학생 공개 설정하기" }).click();
  await expect(page.getByText("연결된 교안이 없습니다.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "교안 추가", exact: true }).click();
  await expect(addDialog.getByRole("checkbox")).toHaveCount(0);
  await addDialog.getByRole("button", { name: "취소", exact: true }).click();
  await page.goto("/curriculum?view=catalog");
  await page.getByRole("button", { name: "Python C1 수정" }).click();
  await courseDialog.getByLabel("설명").fill("교안 삭제 후 과정 정보 수정");
  await courseDialog.getByRole("button", { name: "저장", exact: true }).click();
  await expect(courseDialog).toHaveCount(0);
  expect(mock.getCurriculumMutations().filter(item => item.path.endsWith("/lesson-collections"))).toHaveLength(1);
});

test("전체 삭제 실패에는 교안과 챕터를 유지하고 재시도한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { includeSecondLessonChapter: true, capabilities: ["MATERIALS_EDIT"] });
  let attempts = 0;
  await page.route("**/api/v1/lesson-collections/601?*", route => route.request().method() === "DELETE" && attempts++ === 0 ? route.fulfill({ status: 500, json: {} }) : route.fallback());
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await page.getByRole("button", { name: "교안 비공개로 전환", exact: true }).click();
  for (const succeeds of [false, true]) {
    await page.getByRole("button", { name: "교안 삭제", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "교안 삭제", exact: true }).click();
    if (!succeeds) {
      await expect(page.getByRole("alert")).toHaveCount(1);
      await page.getByRole("button", { name: "목차", exact: true }).click();
      await expect(page.getByRole("checkbox", { name: /선택$/ })).toHaveCount(2);
      await expect(page.getByRole("button", { name: "반복문 프로젝트 챕터 열기", exact: true })).toBeEnabled();
      expect(mock.getLessonDeletions()).toHaveLength(0);
      await page.getByRole("button", { name: "교안 설정", exact: true }).click();
    }
  }
  await expect(page).toHaveURL(/\/lessons$/);
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(mock.getLessonDeletions()).toHaveLength(1);
});

test("확인 중 공개 상태가 바뀌면 충돌 후 최신 상태를 보여 주고 삭제를 막는다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await page.getByRole("button", { name: "교안 비공개로 전환", exact: true }).click();
  await page.getByRole("button", { name: "교안 삭제", exact: true }).click();
  await page.route("**/api/v1/lesson-collections?*", async route => {
    await route.fulfill({ json: { content: [{ id: 601, courseId: 71, title: "파이썬 기초 학습 순서", summary: "", displayOrder: 0, version: 4, published: true, items: [{ id: 701, sequence: 1, lessonId: 201, title: "객체지향: class와 object", audience: "INSTRUCTOR" }, { id: 702, sequence: 2, lessonId: 202, title: "반복문 프로젝트", audience: "STUDENT" }] }], page: 0, size: 100, totalElements: 1, totalPages: 1 } });
  });
  await page.route("**/api/v1/lesson-collections/601?*", route => route.request().method() === "DELETE" ? route.fulfill({ status: 409, json: {} }) : route.fallback());
  await page.getByRole("dialog").getByRole("button", { name: "교안 삭제", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("최신 내용을 확인");
  await expect(page.getByRole("button", { name: "교안 삭제", exact: true })).toBeDisabled();
  await expect(page.getByText("과정·반별 공개", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "목차", exact: true }).click();
  await expect(page.getByRole("button", { name: "반복문 프로젝트 챕터 열기", exact: true })).toBeVisible();
  expect(mock.getLessonDeletions()).toHaveLength(0);
});
