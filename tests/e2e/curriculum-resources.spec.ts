import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installCurriculumBoardMock } from "./support/curriculum-board-fixture";
import { installCourseLinksMock } from "./support/course-lesson-links-fixture";

test("동일 이름 연결은 확인 후 초안에만 저장하고 대회와 게시본을 보존한다", async ({ page }) => {
  const mock = await installCurriculumBoardMock(page, { migrate: true, unpublished: true });
  await page.goto("/curriculum"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: /미연결 과정/ }).click();
  await page.getByRole("button", { name: "같은 이름 1개 연결" }).click();
  await page.getByRole("button", { name: "초안에 연결" }).click();
  await expect(page.getByText(/저장하지 않은 변경/).first()).toBeVisible();
  expect(mock.getWrites()).toHaveLength(0);
  await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await expect.poll(() => mock.getWrites().length).toBe(1);
  expect(mock.getWrites()[0].body.bindings).toContainEqual({ nodeId: "pas1", courseIds: [71], contestIds: [81] });
  expect(mock.getWrites()[0].path).toMatch(/draft$/);
});

for (const width of [320, 1280]) test(width + "px 보드 과목에서 교안 확인 후 수업 추가로 이동한다", async ({ page }) => {
  await installCurriculumBoardMock(page); await installCourseLinksMock(page);
  await page.setViewportSize({ width, height: 800 });
  await page.goto("/curriculum?node=pas1"); await loginAs(page, "관리자");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "교안", exact: true }).click();
  await expect(dialog.getByText("파이썬 기초 학습 순서")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "교안 연결" })).toHaveAttribute("href", "/lessons?view=links&course=71");
  await dialog.getByRole("button", { name: "수업", exact: true }).click();
  await expect(dialog.getByRole("link", { name: "수업 추가" })).toBeVisible();
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await dialog.getByRole("link", { name: "수업 추가" }).click();
  await expect(page.getByRole("dialog", { name: "새 수업 추가" })).toBeVisible();
  await expect(page.getByRole("dialog").locator('select[aria-label="과정 선택"] option:checked')).toContainText("Python AI Studio 1");
});

test("새 수업 설정은 과목 이름을 가져오고 분류를 선택한 뒤 초안에 연결한다", async ({ page }) => {
  const mock = await installCurriculumBoardMock(page);
  let created: Record<string, unknown> | undefined;
  await page.route("**/api/v1/academic/courses*", async route => {
    if (route.request().method() === "POST") {
      created = { ...route.request().postDataJSON(), id: 75, version: 1, code: "INTRO" };
      return route.fulfill({ json: created });
    }
    return created ? route.fulfill({ json: [created] }) : route.fallback();
  });
  await page.goto("/curriculum?node=intro&section=timetable"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "수업 설정 시작" }).click();
  const modal = page.getByRole("dialog", { name: "수업 설정" });
  await expect(modal.getByLabel("과정명")).toHaveValue("공통 입문");
  await expect(modal.getByRole("button", { name: "저장" })).toBeDisabled();
  await modal.getByLabel("분류").selectOption("블록코딩");
  await modal.getByRole("button", { name: "저장" }).click();
  await expect(page.getByRole("link", { name: "수업 추가" })).toHaveAttribute("href", "/schedule?newCourse=75");
  expect(mock.getWrites()).toHaveLength(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await expect.poll(() => mock.getWrites()[0]?.body.bindings).toContainEqual({ nodeId: "intro", courseIds: [75], contestIds: [] });
});
