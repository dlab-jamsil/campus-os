import { mkdir } from "node:fs/promises";
import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";
import { installLifecycleMock } from "./support/student-lifecycle-fixture";
import { installCurriculumBoardMock } from "./support/curriculum-board-fixture";
import { openStudentProfile } from "./support/student-profile";

for (const view of ["detail", "profile"] as const) test(`한 편집 패널에서 독립 API를 저장하고 선택·검색·포커스로 복귀한다 (${view})`, async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByLabel("학생 검색").fill("샘플");
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  if (view === "profile") await openStudentProfile(page);
  await page.getByRole("button", { name: "편집", exact: true }).click();
  const panel = page.getByRole("region", { name: "학생 편집 패널" });
  await panel.getByLabel("이름", { exact: true }).fill("샘플학생변경");
  await panel.getByLabel("보호자 1 연락 메모").fill("오후 연락");
  await expect(panel.getByLabel("현재 단계")).toHaveCount(0);
  await panel.getByLabel("추가할 반").selectOption("46007");
  await panel.getByLabel("수강 시작일").fill("2026-12-05");
  await panel.getByRole("button", { name: "변경 내용 확인", exact: true }).click();
  await expect(panel).toContainText("기존 수강은 유지됩니다");
  await panel.getByRole("button", { name: "변경 사항 저장" }).click();
  await expect(panel).toHaveCount(0);
  if (view === "detail") await expect(page.getByLabel("학생 검색")).toHaveValue("샘플");
  else await expect(page).toHaveURL(/view=profile/);
  await expect(page.getByRole("button", { name: "편집", exact: true })).toBeFocused();
  expect(mock.getStudentMutations().find(m => m.path.endsWith("/students/4"))?.body).not.toHaveProperty("status");
  expect(mock.getStudentMutations().find(m => m.path.endsWith("/students/4"))?.body).not.toHaveProperty("confirmRegistration");
  expect(mock.getCurriculumMutations().filter(m => m.path.endsWith("/current-stage"))).toHaveLength(0);
  expect(mock.getScheduleMutations().find(m => m.path.endsWith("/enrollments"))?.body).toMatchObject({ studentId: 4, effectiveDate: "2026-12-05" });
});

test("학생 편집은 학습 위치를 읽기만 하고, 링크로 커리큘럼 학생 배치의 그 학생 배치 창을 연다", async ({ page }) => {
  const board = await installCurriculumBoardMock(page);
  await page.goto("/students?student=4"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "편집", exact: true }).click();
  const panel = page.getByRole("region", { name: "학생 편집 패널" });
  const position = panel.getByRole("group", { name: "학습 위치" });
  await expect(position.getByRole("combobox")).toHaveCount(0);
  await expect(position).toContainText("현재 과정Python AI Studio 1");
  await expect(position).toContainText("다음 과정Python AI Studio 2");
  await position.getByRole("link", { name: "수강 현황에서 위치 바꾸기" }).click();
  await expect(page).toHaveURL(/\/curriculum\?view=placements&student=4$/);
  const dialog = page.getByRole("dialog", { name: "샘플학생01 학생 배치" });
  await dialog.getByRole("combobox", { name: "현재 과정", exact: true }).selectOption("pas2");
  await dialog.getByRole("button", { name: "배치 저장" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/curriculum\?view=placements$/);
  await expect(page.getByRole("dialog", { name: "학생 위치·이력" })).toHaveCount(0);
  expect(board.getWrites().at(-1)?.body.items[0]).toMatchObject({ studentId: 4, placement: { currentNodeId: "pas2" } });
});

test("배치 권한이 없는 직원은 기존 학습 단계만 읽고 학생 배치 링크를 보지 않는다", async ({ page }) => {
  await page.goto("/students?student=4"); await loginWithCredentials(page, "staff");
  await page.getByRole("button", { name: "편집", exact: true }).click();
  const position = page.getByRole("region", { name: "학생 편집 패널" }).getByRole("group", { name: "학습 위치" });
  await expect(position).toContainText("현재 단계");
  await expect(position.getByRole("combobox")).toHaveCount(0);
  await expect(position.getByRole("link")).toHaveCount(0);
});

for (const width of [1280, 768, 390]) test(`학생 편집과 프로필 헤더 ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
  await installLifecycleMock(page);
  await page.goto("/students?student=4"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "편집", exact: true }).click();
  const panel = page.getByRole("region", { name: "학생 편집 패널" });
  await expect(panel).toBeVisible();
  const name = await panel.getByLabel("이름", { exact: true }).boundingBox();
  const birth = await panel.getByLabel("생년월일").boundingBox();
  expect(name!.height).toBeGreaterThanOrEqual(width <= 800 ? 44 : 40);
  if (width === 768) expect(name!.y).toBe(birth!.y);
  if (width === 1280) await expect(page.getByRole("row", { name: /샘플학생01/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.STUDENT_CONTEXT_CAPTURE) { await mkdir("docs/reviews/555-student-context", { recursive: true }); await page.screenshot({ path: `docs/reviews/555-student-context/edit-${width}.png`, fullPage: true }); }
  await panel.getByRole("button", { name: "편집 취소" }).click();
  await expect(page.getByRole("button", { name: "편집", exact: true })).toBeFocused();
  await openStudentProfile(page);
  await page.getByRole("tab", { name: "출결", exact: true }).click();
  await expect(page.getByRole("tab", { name: "출결", exact: true })).toHaveAttribute("aria-selected", "true");
  const header = page.locator("header").filter({ has: page.getByRole("heading", { name: "샘플학생01", exact: true }) });
  await expect(header.getByRole("button", { name: "휴원 등록" })).toBeVisible();
  await expect(header.getByRole("button", { name: "퇴원 처리" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.STUDENT_CONTEXT_CAPTURE) await page.screenshot({ path: `docs/reviews/555-student-context/profile-${width}.png`, fullPage: false });
  await header.getByRole("button", { name: "휴원 등록" }).click();
  await expect(page.getByRole("dialog", { name: "샘플학생01 학생 휴원 등록" })).toBeVisible();
});
