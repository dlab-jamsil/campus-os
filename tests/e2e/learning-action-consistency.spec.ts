import type { Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { installCurriculumBoardMock } from "./support/curriculum-board-fixture";

const viewports = [{ width: 1280, height: 720 }, { width: 390, height: 844 }];
const ink = "rgb(20, 24, 31)";
const noPageOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const capture = async (page: Page, name: string) => process.env.CAPTURE_REVIEW && await page.screenshot({ path: `docs/reviews/24-learning-actions/${name}.png`, fullPage: true, animations: "disabled" });

test("자격증 관리 행에서 과정 연결·수정·삭제만 한 줄로 정렬하고 삭제 전 영향을 안내한다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await installAuthMock(page);
  await page.goto("/certifications"); await loginAs(page, "관리자");
  const table = page.getByRole("table", { name: "자격증 관리 목록" });
  const row = table.getByRole("row").filter({ hasText: "COS 3급" });
  const header = (await table.getByRole("columnheader", { name: "관리" }).boundingBox())!;
  const buttons = [row.getByRole("button", { name: "COS 3급 과정 연결" }), row.getByRole("button", { name: "COS 3급 수정" }), row.getByRole("button", { name: "COS 3급 삭제" })];
  await expect(buttons[0]).toHaveClass(/icon-button/);
  await expect(row.getByRole("button", { name: /보관|다시 사용/ })).toHaveCount(0);
  await expect(buttons[1]).toHaveClass(/icon-button/);
  await expect(buttons[2]).toHaveClass(/icon-button/);
  const boxes = await Promise.all(buttons.map(async (button) => (await button.boundingBox())!));
  for (const box of boxes) { expect(box.height).toBe(40); expect(box.y).toBeCloseTo(boxes[0].y, 0); }
  expect(boxes[1].width).toBe(40);
  for (let index = 1; index < boxes.length; index++) expect(boxes[index].x).toBeGreaterThanOrEqual(boxes[index - 1].x + boxes[index - 1].width);
  expect(Math.abs(boxes[0].x - header.x)).toBeLessThanOrEqual(1);
  const cell = (await row.getByRole("cell").last().boundingBox())!;
  expect(boxes[2].x + boxes[2].width).toBeLessThanOrEqual(cell.x + cell.width + 1);
  await capture(page, "certification-management-1280");

  await buttons[2].click();
  const dialog = page.getByRole("dialog", { name: "COS 3급 삭제" });
  await expect(dialog).toContainText("취득 기록이 있으면 삭제할 수 없습니다");
  await expect(dialog).not.toContainText("보관");
  const cancel = dialog.getByRole("button", { name: "취소" });
  await expect(cancel).toBeFocused();
  await cancel.press("Enter");
  await expect(dialog).toHaveCount(0);
});

test("과거 비활성 자격증은 직접 다시 사용한 뒤에만 신청·취득을 등록할 수 있다", async ({ page }) => {
  const mock = await installAuthMock(page, { inactiveCertification: true });
  await page.goto("/certifications"); await loginAs(page, "관리자");
  const row = page.getByRole("row").filter({ hasText: "COS 3급" });
  const restore = row.getByRole("button", { name: "COS 3급 다시 사용" });
  const record = row.getByRole("button", { name: "신청·취득 등록" });
  await expect(restore).toBeVisible();
  await expect(record).toHaveCount(0);
  expect(mock.getCertificationMutations()).toEqual([]);
  await restore.press("Enter");
  await expect(record).toBeVisible();
  await expect(restore).toHaveCount(0);
  expect(mock.getCertificationMutations()).toEqual([expect.objectContaining({
    method: "PUT", body: expect.objectContaining({ active: true, version: 0 }),
  })]);
});

for (const viewport of viewports) {
  test(`${viewport.width}px 학생 자격증의 공식 안내 보기는 먹색 밑줄 보조 링크다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await installAuthMock(page);
    await page.goto("/certifications"); await loginAs(page, "샘플학생01");
    const link = page.getByRole("link", { name: "공식 안내 보기" });
    await expect(link).toBeVisible();
    await expect(link).not.toHaveClass(/ghost-button/);
    await expect(link).toHaveCSS("color", ink);
    await expect(link).toHaveCSS("text-decoration-line", "underline");
    await expect(link).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    expect(await noPageOverflow(page)).toBe(true);
    await capture(page, `student-certification-${viewport.width}`);
  });

  test(`${viewport.width}px 커리큘럼 보드는 게시본과 같으면 이유를 보이고 보기 탭과 다시 불러오기가 겹치지 않는다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await installCurriculumBoardMock(page);
    await page.goto("/curriculum"); await loginAs(page, "관리자");
    const publish = page.getByRole("button", { name: "게시", exact: true });
    await expect(publish).toBeDisabled();
    await expect(publish).toHaveAccessibleDescription("게시본과 같음");
    await expect(page.getByText("게시본과 같음", { exact: true })).toBeVisible();

    const tabs = page.getByRole("navigation", { name: "커리큘럼 보기" }).getByRole("button");
    await expect(tabs).toHaveCount(3);
    const tabBoxes = await Promise.all((await tabs.all()).map(async (tab) => (await tab.boundingBox())!));
    for (const box of tabBoxes) expect(box.y).toBeCloseTo(tabBoxes[0].y, 0);
    const catalog = (await page.getByRole("button", { name: /미연결 과정/ }).boundingBox())!;
    const reload = page.getByRole("button", { name: "다시 불러오기" });
    const reloadBox = (await reload.boundingBox())!;
    expect(reloadBox.width).toBe(viewport.width === 390 ? 44 : 40);
    expect(catalog.y + catalog.height / 2).toBeCloseTo(reloadBox.y + reloadBox.height / 2, 0);
    if (viewport.width === 390) {
      // 탭 줄은 화면 폭을 나눠 한 줄에 두고, 미연결 과정 버튼와 다시 불러오기는 그 아래 한 줄의 양 끝에 둔다.
      expect(catalog.y).toBeGreaterThanOrEqual(tabBoxes[0].y + tabBoxes[0].height);
      expect(reloadBox.x + reloadBox.width).toBeCloseTo(tabBoxes[2].x + tabBoxes[2].width, 0);
      expect(catalog.x).toBeCloseTo(tabBoxes[0].x, 0);
    } else {
      expect(reloadBox.y).toBeCloseTo(tabBoxes[0].y, 0);
    }
    expect(await noPageOverflow(page)).toBe(true);
    await capture(page, `curriculum-board-${viewport.width}`);
    await reload.click();
    await expect(publish).toBeDisabled();
  });

  test(`${viewport.width}px 커리큘럼 보기가 하나뿐인 학생에게는 보기 탭 없이 다시 불러오기만 오른쪽에 둔다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await installCurriculumBoardMock(page);
    await page.goto("/progress"); await loginAs(page, "샘플학생01");
    await expect(page.getByText("지금 배우는 과정", { exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "커리큘럼 보기" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "과정 보드", exact: true })).toHaveCount(0);
    const reload = page.getByRole("button", { name: "다시 불러오기" });
    const toolbarRight = await reload.evaluate((element) => element.closest("[class*='toolbarActions']")!.parentElement!.getBoundingClientRect().right);
    const reloadBox = (await reload.boundingBox())!;
    expect(reloadBox.width).toBe(viewport.width === 390 ? 44 : 40);
    expect(reloadBox.x + reloadBox.width).toBeCloseTo(toolbarRight, 0);
    expect(await noPageOverflow(page)).toBe(true);
    await reload.click();
    await expect(page.getByText("지금 배우는 과정", { exact: true })).toBeVisible();
  });

  test(`${viewport.width}px 학생 배치 권한 강사는 과정 보드와 학생 배치 보기를 오간다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await installCurriculumBoardMock(page);
    await page.goto("/curriculum"); await loginAs(page, "Young 강사");
    const tabs = page.getByRole("navigation", { name: "커리큘럼 보기" }).getByRole("button");
    await expect(tabs).toHaveText(["과정 보드", "수강 현황"]);
    await tabs.nth(1).click();
    await expect(page).toHaveURL(/view=placements/);
    await expect(tabs.nth(1)).toHaveAttribute("aria-pressed", "true");
    expect(await noPageOverflow(page)).toBe(true);
  });

  test(`${viewport.width}px 학생 진단 테스트는 남은 개수 배지가 내용 폭만 차지하고 응시 가능한 카드에 시작 동작을 보인다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await installAuthMock(page);
    await page.goto("/testing"); await loginAs(page, "샘플학생01");
    const card = page.getByRole("button", { name: /Python 기초 진단/ });
    await expect(card).toBeEnabled();
    await expect(card).toHaveAccessibleName(/시작하기$/);
    const start = card.getByText("시작하기", { exact: true });
    await expect(start).toBeVisible();
    expect((await start.boundingBox())!.height).toBe(40);
    const badge = (await page.locator(".status-badge").filter({ hasText: /^\d+개$/ }).boundingBox())!;
    expect(badge.width).toBeLessThan(80);
    expect(await noPageOverflow(page)).toBe(true);
    await capture(page, `student-testing-${viewport.width}`);
    await card.click();
    await expect(page.getByRole("dialog", { name: /Python 기초 진단/ })).toBeVisible();
  });
}
