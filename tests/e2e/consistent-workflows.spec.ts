import { expect, loginAs, test } from "./support/core-flow-fixture";

test("학생 상세는 조회로 열리고 편집 중 뒤로가기를 확인한다", async ({ page }) => {
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await expect(page).toHaveURL(/student=4/);
  await expect(page.getByLabel("이름", { exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "기본정보", exact: true }).click();
  await page.getByRole("button", { name: "기본정보 수정", exact: true }).click();
  await page.getByLabel("이름", { exact: true }).fill("저장하지 않은 이름");
  await page.goBack();
  const guard = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
  await expect(guard).toBeVisible();
  await guard.getByRole("button", { name: "계속 작성" }).click();
  await expect(page.getByLabel("이름", { exact: true })).toHaveValue("저장하지 않은 이름");
  await page.getByRole("button", { name: "편집 취소", exact: true }).click();
  await guard.getByRole("button", { name: "닫기" }).click();
  await expect(page.getByRole("button", { name: "기본정보 수정", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "샘플학생01", exact: true })).toBeVisible();
});

test("모바일 출결은 학생명과 상태를 같은 행에서 처리한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/attendance"); await loginAs(page, "관리자");
  const table = page.getByRole("table", { name: "오늘 수업 출결" });
  const row = table.getByRole("row").filter({ has: page.getByRole("rowheader", { name: /샘플학생01/ }) });
  const status = table.getByRole("group", { name: "샘플학생01 출결 상태" });
  const present = status.getByRole("button", { name: "출석" });
  const [r, b, p] = await Promise.all([row.boundingBox(), status.boundingBox(), present.boundingBox()]);
  expect(r).not.toBeNull(); expect(b).not.toBeNull(); expect(p).not.toBeNull();
  expect(b!.x + b!.width).toBeLessThanOrEqual(390);
  expect(p!.height).toBeGreaterThanOrEqual(44);
  expect(b!.y).toBeGreaterThanOrEqual(r!.y); expect(b!.y + b!.height).toBeLessThanOrEqual(r!.y + r!.height + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await present.click(); await expect(present).toHaveAttribute("aria-pressed", "true");
  await table.getByRole("button", { name: "샘플학생01 출결 상세" }).click();
  await expect(table.getByText("보호자", { exact: true }).last()).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(table.getByRole("columnheader", { name: "출결", exact: true })).toBeVisible();
  await expect(table.getByRole("rowheader", { name: /샘플학생01/ })).toBeVisible();
});

test("시간표는 설정 폼 없이 시작하고 관리 작업은 학기 관리에서 연다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/schedule"); await loginAs(page, "관리자");
  await expect(page.getByLabel("시간표 제목", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "새 학기 만들기", exact: true })).toHaveCount(0);
  const control = await page.getByRole("button", { name: "수업 추가", exact: true }).boundingBox();
  expect(control!.y).toBeLessThan(180);
  await page.getByRole("button", { name: "학기 관리", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "학기 관리" })).toBeVisible();
  await expect(page.getByLabel("시간표 제목")).toBeVisible();
});

test("학기 생성은 휴강일을 골라 11회 수업 일정을 확인한다", async ({ page }) => {
  await page.goto("/schedule"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "학기 관리", exact: true }).click();
  await page.getByRole("button", { name: "새 학기 만들기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "새 학기 만들기" });
  await dialog.getByLabel("시작일", { exact: true }).fill("2027-03-02");
  await expect(dialog.getByText("11회 수업 · 예상 마지막 수업 2027-05-11", { exact: true })).toBeVisible();
  await dialog.getByLabel("휴강일", { exact: true }).fill("2027-03-09");
  await dialog.getByRole("button", { name: "추가", exact: true }).click();
  await expect(dialog.getByText("11회 수업 · 예상 마지막 수업 2027-05-18", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("list", { name: "예상 수업일" }).getByRole("listitem")).toHaveCount(12);
  await dialog.getByRole("button", { name: "2027-03-09 휴강일 삭제" }).click();
  await expect(dialog.getByRole("list", { name: "예상 수업일" }).getByRole("listitem")).toHaveCount(11);
});

test("모바일 메뉴는 접혀 시작하고 시간표 도구 모음은 겹치지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/schedule"); await loginAs(page, "관리자");
  const nav = page.getByRole("complementary", { name: "주 메뉴" });
  const sidebar = await nav.boundingBox();
  expect(sidebar!.height).toBeLessThanOrEqual(72);
  const views = await page.getByLabel("시간표 화면 방식", { exact: true }).boundingBox();
  const add = await page.getByRole("button", { name: "수업 추가", exact: true }).boundingBox();
  expect(add!.y + add!.height).toBeLessThanOrEqual(views!.y);
  await expect(page.getByRole("link", { name: "출결", exact: true })).toBeHidden();
  await page.getByRole("button", { name: "메뉴 열기", exact: true }).click();
  await page.getByRole("link", { name: "출결", exact: true }).click();
  await expect(page).toHaveURL(/\/attendance$/);
  await expect(page.getByRole("button", { name: "메뉴 열기", exact: true })).toBeVisible();
});

test("시작일이 미등록된 기존 학생도 배정 명단을 열 수 있다", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-09-18T12:00:00Z"));
  await page.route("**/api/v1/academic/classes/46007/roster", async (route) => {
    await route.fulfill({ json: {
      classId: 46007, activeCount: 1,
      items: [{ enrollmentId: 902, enrollmentVersion: 4, studentId: 4, studentName: "샘플학생01", grade: "초5", status: "ENROLLED", effectiveFrom: "0001-01-01" }],
    } });
  });
  await page.goto("/schedule"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "학생 배정", exact: true }).click();
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  await page.getByRole("button", { name: /토요 파이썬/ }).first().click();
  const dialog = page.getByRole("region", { name: "시간표 학생 배정" });
  await expect(dialog.getByText("샘플학생01", { exact: true })).toBeVisible();
  await expect(dialog.getByText(/수강 시작일 미등록/)).toBeVisible();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
});
