import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("전체 비공개와 재공개가 초안 설정을 보존하고 새로고침에 유지된다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  const manager = page.getByRole("region", { name: "교안 관리", exact: true });
  await manager.getByRole("button", { name: "교안 설정", exact: true }).click();
  await expect(manager.getByText("과정·반별 공개", { exact: true })).toBeVisible();
  await manager.getByRole("button", { name: "교안 비공개로 전환" }).click();
  await expect(manager.getByText("교안 비공개", { exact: true })).toBeVisible();
  expect(mock.getLessonCollectionMutations().at(-1)).toEqual({ allStudents: false, published: false, version: 2 });
  await page.reload();
  await manager.getByRole("button", { name: "교안 설정", exact: true }).click();
  await expect(manager.getByText("교안 비공개", { exact: true })).toBeVisible();
  await manager.getByRole("button", { name: "목차", exact: true }).click();
  await expect(manager.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: /객체지향.*선택/ }) }).getByText("초안", { exact: true })).toBeVisible();
  await manager.getByRole("button", { name: "교안 설정", exact: true }).click();
  await manager.getByLabel("교안 제목", { exact: true }).fill("공개 상태를 유지하는 제목 수정");
  await manager.getByRole("button", { name: "설정 저장" }).click();
  await expect(manager.getByRole("heading", { name: "공개 상태를 유지하는 제목 수정" })).toBeVisible();
  await expect(manager.getByText("교안 비공개", { exact: true })).toBeVisible();
  await manager.getByRole("button", { name: "과정·반별 공개하기", exact: true }).click();
  await expect(manager.getByText("과정·반별 공개", { exact: true })).toBeVisible();
  expect(mock.getLessonCollectionMutations().at(-1)).toEqual({ allStudents: false, published: true, version: 4 });
  expect(mock.getLessonMutations()).toHaveLength(0);
});

test("공개 변경 실패는 현재 상태와 제목 초안을 보존한다", async ({ page }) => {
  await page.route("**/api/v1/lesson-collections/601/publication", route => route.fulfill({ status: 500, json: { message: "저장하지 못했습니다." } }));
  await page.goto("/lessons?collection=601&view=manage"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "교안 설정" }).click();
  await page.getByLabel("교안 제목", { exact: true }).fill("아직 저장하지 않은 이름");
  await page.getByRole("button", { name: "교안 비공개로 전환" }).click();
  const manager = page.getByRole("region", { name: "교안 관리", exact: true });
  await expect(manager.getByRole("alert")).toBeVisible();
  await expect(manager.getByText("과정·반별 공개", { exact: true })).toBeVisible();
  await expect(page.getByLabel("교안 제목", { exact: true })).toHaveValue("아직 저장하지 않은 이름");
});

test("새 교안은 비공개로 시작하고 초안만 있으면 공개를 안내한다", async ({ page }) => {
  await page.goto("/lessons"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "교안 만들기", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("교안명", { exact: true }).fill("새로 만드는 교안");
  await dialog.getByRole("button", { name: "교안 만들기", exact: true }).click();
  await page.getByRole("button", { name: "교안 설정", exact: true }).click();
  await expect(page.getByText("교안 비공개", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "과정·반별 공개하기", exact: true })).toBeDisabled();
});

test("학생은 비공개 교안의 직접 URL에서도 내용을 보지 않는다", async ({ page }) => {
  await page.route("**/api/v1/lesson-collections?*", async route => route.fulfill({ json: { content: [{ id: 601, courseId: 71, title: "비공개 교안", summary: "", displayOrder: 0, version: 3, published: false, items: [{ id: 701, sequence: 1, lessonId: 201, title: "초안", audience: "STUDENT" }] }], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "샘플학생01");
  await expect(page.getByText("비공개 교안", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "교안 관리", exact: true })).toHaveCount(0);
});

test("제한을 해제한 챕터만 전체 학생에게 공개하고 다시 과정별 공개로 돌린다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.goto("/lessons?collection=601&view=manage");
  await loginAs(page, "관리자");
  const manager = page.getByRole("region", { name: "교안 관리", exact: true });
  const settings = manager.getByRole("button", { name: "교안 설정", exact: true });
  await settings.click();
  const publish = manager.getByRole("button", { name: "전체 학생 공개", exact: true });
  await expect(publish).toBeDisabled();
  await manager.getByText(/반·단계 제한이 있는 챕터/).click();
  await manager.getByRole("button", { name: "제한 해제" }).click();
  await page.getByRole("button", { name: "제한 해제", exact: true }).last().click();
  await publish.click();
  await expect(manager.getByText("전체 학생 공개 중", { exact: true })).toBeVisible();
  expect(mock.getLessonCollectionMutations().at(-1)).toMatchObject({ published: true, allStudents: true });
  await page.reload();
  await settings.click();
  await manager.getByRole("button", { name: "과정·반별 공개로 전환" }).click();
  await expect(manager.getByText("과정·반별 공개", { exact: true })).toBeVisible();
  expect(mock.getLessonCollectionMutations().at(-1)).toMatchObject({ published: true, allStudents: false });
});
