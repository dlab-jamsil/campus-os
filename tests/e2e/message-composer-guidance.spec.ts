import type { Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

const confirmButton = (page: Page) => page.getByRole("button", { name: "발송 내용 확인", exact: true });

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`발송 내용 확인이 막히면 빠진 항목을 버튼 옆에 알리고 채우면 사라진다 ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.unroute("**/api/v1/**");
    await installAuthMock(page);
    await page.goto("/messages"); await loginAs(page, "관리자");
    await expect(page.getByRole("list", { name: "발송 대상 학생" }).getByRole("checkbox").first()).toBeVisible();

    const button = confirmButton(page);
    await expect(button).toBeDisabled();
    await expect(button).toHaveAccessibleDescription("확인하려면 채워 주세요: 제목 · 받을 학생 · 발송 내용");

    const hint = page.getByText(/^확인하려면 채워 주세요:/);
    const [buttonBox, hintBox] = [await button.boundingBox(), await hint.boundingBox()];
    expect(buttonBox && hintBox).toBeTruthy();
    // The hint sits beside the button on desktop and wraps under it on a phone, never overlapping it.
    const overlaps = hintBox!.x < buttonBox!.x + buttonBox!.width && buttonBox!.x < hintBox!.x + hintBox!.width && hintBox!.y < buttonBox!.y + buttonBox!.height && buttonBox!.y < hintBox!.y + hintBox!.height;
    expect(overlaps).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await page.getByLabel("제목", { exact: true }).fill("수업 안내");
    await expect(button).toHaveAccessibleDescription("확인하려면 채워 주세요: 받을 학생 · 발송 내용");
    await page.getByRole("list", { name: "발송 대상 학생" }).getByRole("checkbox").first().check();
    await page.getByLabel("예약 시각").fill("2020-01-01T09:00");
    await expect(button).toHaveAccessibleDescription("확인하려면 채워 주세요: 발송 내용 현재보다 늦은 예약 시각을 선택해 주세요.");
    await page.getByLabel("예약 시각").fill("");
    await page.getByLabel("발송 내용", { exact: true }).fill("다음 주 수업 안내입니다.");
    await expect(hint).toHaveCount(0);
    await expect(button).toBeEnabled();

    await page.getByLabel("대상 조건").selectOption("CLASS");
    await expect(button).toHaveAccessibleDescription("확인하려면 채워 주세요: 수업");
  });
}
