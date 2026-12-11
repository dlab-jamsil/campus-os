import { readFileSync } from "node:fs";
import { expect, loginAs, test } from "./support/core-flow-fixture";

test("페이지 없는 챕터도 목록을 열고 첫 페이지를 작성해 저장할 수 있다", async ({ page }) => {
  const fixture = JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8"));
  await page.route("**/api/v1/lessons?*", async (route) => {
    await route.fulfill({ json: { ...fixture, content: [{ ...fixture.content[0], units: [] }] } });
  });
  await page.goto("/lessons"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await page.getByRole("button", { name: /챕터 열기$/ }).first().click();
  await expect(page.getByText("아직 등록된 페이지가 없습니다.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await page.getByRole("button", { name: "페이지 추가", exact: true }).click();
  await page.getByLabel("페이지 제목", { exact: true }).fill("첫 페이지");
  const saved = page.waitForResponse((response) => response.url().endsWith("/api/v1/lessons/201") && response.request().method() === "PUT");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  expect((await saved).ok()).toBeTruthy();
  await page.getByRole("button", { name: "보기 화면", exact: true }).click();
  await expect(page.getByText("아직 등록된 페이지가 없습니다.", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "첫 페이지", exact: true })).toBeVisible();
});
