import { readFileSync } from "node:fs";
import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const width of [390, 768, 1280]) test(`${width}px 긴 교안 끝에서 실습을 열고 복습할 때 바로 표시한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  const lesson = JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
  lesson.units[0].contentBlocks = [
    ...Array.from({ length: 25 }, (_, index) => ({ id: `p-${index}`, type: "paragraph", text: `예제 ${index + 1}에서 변수에 저장한 값을 확인해 보세요.` })),
    { id: "example", type: "code", language: "python", code: "print(25)" },
  ];
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [lesson], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "샘플학생01");
  const paper = page.getByRole("region", { name: "교안 설명" });
  const activity = page.getByRole("complementary", { name: "문제 풀이" });
  await expect(paper).toBeVisible();
  await expect(activity).toHaveCount(0);
  await paper.press("End");
  await expect(activity).toBeInViewport();
  await expect(paper.getByText("예제 25에서", { exact: false })).toBeInViewport();
  await expect(activity.locator(".cm-content").first()).toBeVisible();
  await page.screenshot({ path: `.impeccable/review/reading-first-${width}.png` });
  if (width < 901) await activity.scrollIntoViewIfNeeded();
  await expect(activity.locator(".cm-content").first()).toBeInViewport();
  await page.reload();
  await expect(paper).toBeVisible();
  if (width < 901) await page.getByRole("group", { name: "학습 영역" }).getByText("실습").click();
  await expect(activity).toBeInViewport();
});

for (const immediate of [false, true]) test(`페이지 설정으로 문제 표시와 예제 실행을 제어한다 (즉시 표시 ${immediate})`, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const lesson = JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0];
  const unit = lesson.units[0];
  unit.studyOptions = { showExercisesImmediately: immediate, openOnReview: false, allowExampleRun: immediate, allowExampleEdit: false };
  unit.contentBlocks = [
    { id: "sample", type: "code", language: "python", code: "print(7)", purpose: "example" },
    ...Array.from({ length: 25 }, (_, index) => ({ id: `p-${index}`, type: "paragraph", text: "변수에 저장한 값을 확인해 보세요." })),
    { id: "example", type: "code", language: "python", code: "print(25)" },
  ];
  await page.route("**/api/v1/lessons?*", route => route.fulfill({ json: { content: [lesson], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "샘플학생01");
  const paper = page.getByRole("region", { name: "교안 설명" });
  const activity = page.getByRole("complementary", { name: "문제 풀이" });
  await expect(paper.locator("pre").first()).toContainText("print(7)");
  await expect(paper.getByRole("button", { name: "수정", exact: true })).toHaveCount(0);
  await expect(paper.getByRole("button", { name: "실행", exact: true })).toHaveCount(immediate ? 1 : 0);
  await expect(activity).toHaveCount(immediate ? 1 : 0);
  if (!immediate) {
    await paper.press("End");
    await expect(activity).toBeInViewport();
    await page.reload();
    await expect(paper).toBeVisible();
    await expect(activity).toHaveCount(0);
  }
});
