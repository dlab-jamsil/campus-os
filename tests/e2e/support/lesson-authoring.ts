import { expect, type Page } from "@playwright/test";

/**
 * The 교안·실습 switch exists only at 900px and below and renders in the same
 * commit as the authoring panes. Wait for those panes so an instant visibility
 * check cannot skip the switch while the editor is still mounting.
 */
async function authoringPanes(page: Page) {
  await page.locator('section[data-paper][aria-label="본문과 자료 편집"]').waitFor({ state: "attached" });
}

export async function openPaper(page: Page) {
  const edit = page.getByRole("button", { name: "챕터 편집", exact: true });
  await expect(edit.or(page.getByRole("button", { name: "보기 화면", exact: true }))).toBeVisible();
  if (await edit.isVisible()) await edit.click();
  await authoringPanes(page);
  const paper = page.getByRole("group", { name: "편집 영역" }).getByRole("button", { name: "교안", exact: true });
  if (await paper.isVisible()) await paper.click();
  const back = page.getByRole("button", { name: "본문으로 돌아가기", exact: true });
  if (await back.isVisible()) await back.click();
}

export async function pageTool(page: Page, name: string) {
  await openPaper(page);
  await page.getByRole("button", { name: "페이지 도구", exact: true }).click();
  await page.getByRole("group", { name: "페이지 도구" }).getByRole("button", { name, exact: true }).click();
}

export async function openExercisePane(page: Page) {
  await authoringPanes(page);
  const switcher = page.getByRole("group", { name: "편집 영역" }).getByRole("button", { name: "실습", exact: true });
  if (await switcher.isVisible()) await switcher.click();
}

export async function openExerciseSettings(page: Page) {
  await openExercisePane(page);
  const settings = page.getByRole("button", { name: "실습 상세 설정", exact: true });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
}

export async function addLessonQuestion(page: Page, kind = "choice") {
  await openExerciseSettings(page);
  const pane = page.getByRole("complementary", { name: "문제와 실습 편집", exact: true });
  await pane.getByRole("button", { name: "문제 추가", exact: true }).click();
  await pane.getByRole("button", { name: ({ choice: "객관식 추가", short: "단답형 추가", essay: "서술형 추가", code: "코드 실습 추가" } as Record<string, string>)[kind], exact: true }).click();
  if (kind === "choice") {
    await pane.getByLabel("보기 1 내용", { exact: true }).fill("선택지 1");
    await pane.getByLabel("보기 2 내용", { exact: true }).fill("선택지 2");
  }
  return pane;
}

// An enabled button can become disabled between Playwright's actionability check
// and its click when the debounce starts autosaving. Wait for persisted drafts,
// not merely a momentarily enabled button, before interacting with save/upload.
export async function waitForLessonAutosave(page: Page) {
  const pages = page.getByRole("combobox", { name: "페이지 선택", exact: true });
  await expect(pages).toBeVisible();
  await expect(pages.locator("option").filter({ hasText: "(작성 중)" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "저장", exact: true })).toBeEnabled();
}

// Click before React disables controls for the pending request.
export async function installPageSaveClick(page: Page) {
  await page.addInitScript(() => {
    const request = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const response = request(input, init);
      if (init?.method === "PUT" && String(input).endsWith("/lessons/201/units/401")) {
        window.fetch = request;
        document.querySelector<HTMLButtonElement>("[data-click-on-save]")?.click();
      }
      return response;
    };
  });
}
