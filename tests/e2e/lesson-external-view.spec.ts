import type { Page } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";

const externalLesson = { id: 201, courseId: null, title: "Python 실습실", description: "브라우저 실습 환경", type: "EXTERNAL", externalUrl: "https://python.example.com/start", audience: "STUDENT", version: 1, stageIds: [], classIds: [], tags: [], units: [] };

async function withExternalLesson(page: Page) {
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [externalLesson], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) test(`${viewport.width}px 학생은 외부 교안을 정돈된 화면에서 확인하고 새 탭으로 연다`, async ({ page }) => {
  await page.setViewportSize(viewport);
  await withExternalLesson(page);
  await page.goto("/lessons?collection=601&chapter=201");
  await loginAs(page, "샘플학생01");
  const card = page.getByRole("article", { name: "Python 실습실" });
  await expect(card).toBeVisible();
  await expect(card.getByText("python.example.com", { exact: true })).toBeVisible();
  // 학생에게 내부 공개 상태와 단계 배지를 보여주지 않는다.
  await expect(card.getByText("학생 공개", { exact: true })).toHaveCount(0);
  const open = card.getByRole("link", { name: /새 탭에서 열기/ });
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(open).toHaveAttribute("href", "https://python.example.com/start");
  await expect(open).toHaveAttribute("rel", /noopener/);
  const box = (await card.boundingBox())!;
  const chapter = (await page.locator("[data-classroom-book]").boundingBox())!;
  expect(box.x - chapter.x).toBeGreaterThanOrEqual(12);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("교직원의 학생 화면 버튼은 외부 사이트로 이동하지 않고 학생에게 보이는 화면을 보여준다", async ({ page }) => {
  await withExternalLesson(page);
  await page.goto("/lessons?external=201");
  await loginAs(page, "관리자");
  const popups: string[] = [];
  page.context().on("page", popup => popups.push(popup.url()));
  await page.getByRole("button", { name: "학생 화면", exact: true }).click();
  const preview = page.getByRole("region", { name: "학생에게 보이는 모습" });
  await expect(preview.getByRole("link", { name: /새 탭에서 열기/ })).toBeVisible();
  await expect(page).toHaveURL(/\/lessons\?external=201$/);
  expect(popups).toEqual([]);
  await page.getByRole("button", { name: "교안 정보", exact: true }).click();
  await expect(preview).toHaveCount(0);
  await expect(page.getByRole("link", { name: /사이트 열기/ })).toHaveAttribute("target", "_blank");
});
