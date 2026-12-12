import type { Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { installCurriculumBoardMock } from "./support/curriculum-board-fixture";

const viewports = [{ width: 1280, height: 720 }, { width: 390, height: 844 }];
const ink = "rgb(20, 24, 31)";
const noPageOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const capture = async (page: Page, name: string) => process.env.CAPTURE_REVIEW && await page.screenshot({ path: `docs/reviews/24-learning-actions/${name}.png`, fullPage: true, animations: "disabled" });

test("자격증 관리 행은 수정만 아이콘이고 과정 연결·보관은 텍스트 버튼으로 한 줄에 있으며 '관리' 헤더와 왼쪽 끝이 맞고 '보관'은 확인 후에만 저장한다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await installAuthMock(page);
  const writes: Record<string, unknown>[] = [];
  page.on("request", (request) => { if (request.method() === "PUT" && /\/api\/v1\/certifications\/\d+$/.test(new URL(request.url()).pathname)) writes.push(request.postDataJSON()); });
  await page.goto("/certifications"); await loginAs(page, "관리자");
  const table = page.getByRole("table", { name: "자격증 관리 목록" });
  const row = table.getByRole("row").filter({ hasText: "COS 3급" });
  const header = (await table.getByRole("columnheader", { name: "관리" }).boundingBox())!;
  const buttons = [row.getByRole("button", { name: "COS 3급 과정 연결" }), row.getByRole("button", { name: "COS 3급 수정" }), row.getByRole("button", { name: "COS 3급 보관" }), row.getByRole("button", { name: "COS 3급 삭제" })];
  // 아이콘만으로 뜻이 분명한 수정만 아이콘 버튼이고, 나머지는 보이는 문구가 있다.
  await expect(buttons[0]).toHaveText("과정 연결");
  await expect(buttons[2]).toHaveText("보관");
  await expect(buttons[1]).toHaveClass(/icon-button/);
  for (const text of [buttons[0], buttons[2]]) await expect(text).not.toHaveClass(/icon-button/);
  const boxes = await Promise.all(buttons.map(async (button) => (await button.boundingBox())!));
  for (const box of boxes) { expect(box.height).toBe(40); expect(box.y).toBeCloseTo(boxes[0].y, 0); }
  expect(boxes[1].width).toBe(40);
  for (let index = 1; index < boxes.length; index++) expect(boxes[index].x).toBeGreaterThanOrEqual(boxes[index - 1].x + boxes[index - 1].width);
  expect(Math.abs(boxes[0].x - header.x)).toBeLessThanOrEqual(1);
  const cell = (await row.getByRole("cell").last().boundingBox())!;
  expect(boxes[3].x + boxes[3].width).toBeLessThanOrEqual(cell.x + cell.width + 1);
  await capture(page, "certification-management-1280");

  await buttons[2].click();
  const dialog = page.getByRole("dialog", { name: "자격증을 보관할까요?" });
  await expect(dialog).toContainText("기존 준비·취득 기록은 그대로 남고");
  await dialog.getByRole("button", { name: "취소" }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes).toEqual([]);

  await buttons[2].click();
  await dialog.getByRole("button", { name: "보관", exact: true }).click();
  await expect(row.getByRole("button", { name: "COS 3급 다시 사용" })).toBeVisible();
  expect(writes).toEqual([expect.objectContaining({ active: false })]);
  await expect(row.getByText("보관됨", { exact: true })).toBeVisible();
  // 되돌리기는 확인 없이 바로 저장한다.
  await row.getByRole("button", { name: "COS 3급 다시 사용" }).click();
  await expect(row.getByRole("button", { name: "COS 3급 보관" })).toBeVisible();
  expect(writes.at(-1)).toEqual(expect.objectContaining({ active: true }));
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
    const catalog = (await page.getByRole("link", { name: "수업 기준정보" }).boundingBox())!;
    const reload = page.getByRole("button", { name: "다시 불러오기" });
    const reloadBox = (await reload.boundingBox())!;
    expect(reloadBox.width).toBe(40);
    expect(catalog.y + catalog.height / 2).toBeCloseTo(reloadBox.y + reloadBox.height / 2, 0);
    if (viewport.width === 390) {
      // 탭 줄은 화면 폭을 나눠 한 줄에 두고, 기준정보 링크와 다시 불러오기는 그 아래 한 줄의 양 끝에 둔다.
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
    expect(reloadBox.width).toBe(40);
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
    await expect(tabs).toHaveText(["과정 보드", "학생 배치"]);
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
