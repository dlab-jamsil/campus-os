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
    await expect(button).toHaveAccessibleDescription("확인하려면 채워 주세요: 발송 내용 · 예약 시각(현재 이후)");
    await page.getByLabel("예약 시각").fill("");
    await page.getByLabel("발송 내용", { exact: true }).fill("다음 주 수업 안내입니다.");
    await expect(hint).toHaveCount(0);
    await expect(button).toBeEnabled();

    await page.getByLabel("대상 조건").selectOption("CLASS");
    await expect(button).toHaveAccessibleDescription("확인하려면 채워 주세요: 수업");
  });
}

test("템플릿 사용 안 함은 사라지고 되돌릴 수 없음을 확인받고, 취소하면 요청하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page);
  const inUseAlimtalk = { id: 1202, code: "MSG-ALIMTALK", name: "수업 전 알림톡", content: "{{student}} 학생의 수업이 곧 시작됩니다.", channel: "ALIMTALK", providerBinding: { id: 2201, provider: "PPURIO", channel: "ALIMTALK", providerTemplateId: "KA-LESSON", status: "PENDING", providerRevision: null, lastSyncedAt: "2026-08-25T03:00:00Z", failureCode: null, version: 0 }, active: true, version: 1 };
  const deletes: string[] = [];
  let deactivated = false;
  // Served after the core mock: the server lists only templates in use, so 휴강 안내 leaves the list once deactivated.
  await page.route("**/api/v1/messages/templates**", async route => {
    const request = route.request(); const url = new URL(request.url());
    if (request.method() === "DELETE") { deletes.push(`${url.pathname}${url.search}`); deactivated = true; return route.fulfill({ status: 204, body: "" }); }
    if (request.method() === "GET" && url.pathname.endsWith("/messages/templates") && deactivated) return route.fulfill({ json: [inUseAlimtalk] });
    return route.fallback();
  });
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  const list = page.getByLabel("템플릿 목록");
  await list.getByRole("button", { name: /휴강 안내/ }).click();
  await expect(list.getByRole("button", { name: /휴강 안내/ })).toContainText("문자 · 사용 중");

  await page.getByRole("button", { name: "사용 안 함", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "템플릿을 사용 안 함으로 변경할까요?" });
  await expect(dialog).toContainText("‘휴강 안내’ 템플릿이 목록과 새 발송의 템플릿 선택에서 사라지며, 지금은 화면에서 되돌릴 수 없습니다.");
  await expect(dialog.getByRole("button", { name: "취소" })).toBeFocused();
  await dialog.getByRole("button", { name: "취소" }).click();
  await expect(dialog).toHaveCount(0);
  expect(deletes).toEqual([]);

  await page.getByRole("button", { name: "사용 안 함", exact: true }).click();
  await dialog.getByRole("button", { name: "사용 안 함", exact: true }).click();
  await expect.poll(() => deletes).toEqual(["/api/v1/messages/templates/1201?version=1"]);
  await expect(list.getByRole("button", { name: /휴강 안내/ })).toHaveCount(0);
  await page.getByRole("tab", { name: "새 발송", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "템플릿", exact: true }).getByRole("option", { name: "휴강 안내" })).toHaveCount(0);
});
