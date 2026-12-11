import { addLessonQuestion, openExerciseSettings, openPaper, pageTool } from "./support/lesson-authoring";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("미완성 문제를 페이지별로 저장하고 새로고침해도 복원한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await page.getByLabel("페이지 제목", { exact: true }).fill("");
  await addLessonQuestion(page);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  expect(mock.getLessonMutations().at(-1)).toMatchObject({ savedUnitId: 401, unit: { title: "" } });
  await expect(page.getByRole("button", { name: "형식 확인", exact: true })).toHaveCount(0);
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
  await page.reload(); await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await expect(page.getByLabel("페이지 제목", { exact: true })).toBeEmpty();
  await openExerciseSettings(page);
  await page.getByRole("tab", { name: /^문제 / }).click();
  await expect(page.getByLabel("문제 내용", { exact: true })).toBeEmpty();
});

test("저장 응답을 기다리는 중 입력한 내용과 실패한 초안을 새로고침 후에도 보존한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  let release!: () => void; const delayed = new Promise<void>(resolve => { release = resolve; });
  let received = false;
  await page.route("**/api/v1/lessons/201/units/401", async route => { received = true; await delayed; await route.fallback(); }, { times: 1 });
  const title = page.getByLabel("페이지 제목", { exact: true });
  await title.fill("먼저 작성한 내용"); await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect.poll(() => received).toBeTruthy();
  await title.fill("저장 중에 추가한 내용"); release();
  await expect(title).toHaveValue("저장 중에 추가한 내용");
  await expect.poll(() => mock.getLessonMutations().some(item => (item.unit as { title?: string })?.title === "저장 중에 추가한 내용")).toBeTruthy();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toHaveCount(0);
  let nextSaveResponse = Promise.resolve();
  await page.route("**/api/v1/lessons/201/units/401", async route => {
    await nextSaveResponse;
    await route.fulfill({ status: 503, json: { message: "연결을 확인해 주세요." } });
  });
  await title.fill("연결이 끊겨도 남아 있어야 하는 내용"); await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("작성 내용은 그대로 남아 있습니다.")).toBeVisible();
  // Observe recovery before the next failed autosave replaces its notice.
  const retry = Promise.withResolvers<void>();
  nextSaveResponse = retry.promise;
  try {
    await page.reload();
    await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
    await expect(page.getByText("이 브라우저에 남아 있던 작성 내용을 복구했습니다.")).toBeVisible();
  } finally {
    retry.resolve();
  }
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await expect(title).toHaveValue("연결이 끊겨도 남아 있어야 하는 내용");
});

test("자료 팝업 바깥 클릭과 Escape가 입력한 내용을 지우지 않는다", async ({ page }) => {
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await pageTool(page, "첨부 자료");
  await page.getByRole("button", { name: "자료 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "자료 추가" });
  await dialog.getByLabel("자료명", { exact: true }).fill("작성 중인 자료명");
  await page.mouse.click(2, 2); await page.keyboard.press("Escape");
  await expect(dialog.getByLabel("자료명", { exact: true })).toHaveValue("작성 중인 자료명");
});

test("한 페이지가 저장에 실패해도 다른 페이지를 저장하며 실패한 초안은 남는다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await page.route("**/api/v1/lessons/201/units/401", route => route.fulfill({ status: 400, json: { code: "CONTENT_BLOCKS_INVALID" } }));
  await page.getByLabel("페이지 제목", { exact: true }).fill("실패해도 보관할 페이지");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("작성 내용은 그대로 남아 있습니다.")).toBeVisible();
  const pages = page.getByRole("combobox", { name: "페이지 선택", exact: true });
  await pages.selectOption({ index: 1 });
  await page.getByLabel("페이지 제목", { exact: true }).fill("독립적으로 저장할 페이지");
  await expect.poll(() => mock.getLessonMutations().some(item => item.savedUnitId === 402)).toBeTruthy();
  await pages.selectOption({ index: 0 });
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("실패해도 보관할 페이지");
  await page.reload(); await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("실패해도 보관할 페이지");
});
