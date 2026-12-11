import type { Page } from "@playwright/test";

export async function showReaderPane(page: Page, name: "교안" | "실습" = "실습") {
  if ((page.viewportSize()?.width ?? 1280) <= 900) {
    await page.getByRole("group", { name: "학습 영역" }).getByRole("button", { name, exact: true }).click();
  }
}
