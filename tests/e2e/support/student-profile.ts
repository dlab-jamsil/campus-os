import { expect, type Page } from "@playwright/test";

/**
 * Open the full profile from the student reading panel. The router renders the
 * profile in a transition, so the reading panel stays interactive until the
 * profile commits; acting earlier edits a panel that the profile then replaces.
 */
export async function openStudentProfile(page: Page) {
  await page.getByRole("link", { name: "프로필", exact: true }).click();
  await expect(page.getByRole("tablist", { name: "학생 프로필 탭", exact: true })).toBeVisible();
}
