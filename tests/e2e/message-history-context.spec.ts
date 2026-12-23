import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { installMessages } from "./support/messaging-follow-up-fixture";
import { deletedStudentCampaign, installProductionShapedMessages } from "./support/messages-production-shapes";

for (const width of [390, 768, 1280]) {
  const viewport = { width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 };

  test(`${width}px 다시 보내기 전에 수신자와 요청 시각을 확인하고 취소할 수 있다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.unroute("**/api/v1/**");
    const mock = await installAuthMock(page);
    await page.goto("/messages");
    await loginAs(page, "관리자");
    await page.getByRole("tab", { name: /문자 기록/ }).click();
    const retry = page.getByRole("button", { name: "다시 보내기", exact: true });
    await retry.click();
    const dialog = page.getByRole("dialog", { name: "다시 보낼까요?" });
    await expect(dialog).toContainText("샘플학생01 어머니 · 010-****-5678");
    await expect(dialog).toContainText("기존 휴강 안내");
    await expect(dialog).toContainText(/발송 요청 · 2026년 8월 25일.*오후 3:00/);
    await expect(dialog).toContainText("다시 보내면 문자 비용이 발생해요.");
    const cancel = dialog.getByRole("button", { name: "취소" });
    const confirm = dialog.getByRole("button", { name: "다시 보내기" });
    await expect(cancel).toBeFocused();
    // Wait for the dialog to settle before comparing positions across frames.
    await dialog.evaluate(async node => {
      await Promise.all(node.getAnimations().map(animation => animation.finished));
    });
    const box = (await confirm.boundingBox())!;
    expect(box.y).toBeCloseTo((await cancel.boundingBox())!.y, 0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    await cancel.press("Enter");
    await expect(dialog).toBeHidden();
    expect(mock.getMessageMutations()).toHaveLength(0);
    await retry.click();
    await confirm.click();
    await expect.poll(() => mock.getMessageMutations().map(item => item.path)).toEqual(["/api/v1/messages/deliveries/901/retry"]);
  });

  test(`${width}px 결과를 대조할 때 발송 정보와 조회 키가 함께 보인다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await installMessages(page);
    await page.goto("/messages");
    await loginAs(page, "관리자");
    await page.getByRole("tab", { name: /문자 기록/ }).click();
    await page.getByRole("button", { name: "뿌리오에서 확인 후 기록" }).click();
    const dialog = page.getByRole("dialog", { name: "발송 결과 확인" });
    await expect(dialog.locator("dd")).toHaveText(["샘플학생01 어머니", "010-****-5678", "수업 안내", /2026년 12월 10일.*오후 3:00/, "mock-reference"]);
    await expect(dialog.getByText("mock-reference")).toBeInViewport();
    expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "알림", exact: true }).click();
    const drawer = page.getByRole("dialog", { name: "알림 기록" });
    await expect(drawer.getByText("운영기록", { exact: true })).toBeVisible();
    await expect(drawer).not.toContainText("OPERATION");
  });
}

test("최초 발송 시각이 있으면 요청 시각 대신 표시한다", async ({ page }) => {
  await installProductionShapedMessages(page);
  await page.goto("/messages");
  await loginAs(page, "관리자");
  await page.getByRole("tab", { name: /문자 기록/ }).click();
  await page.getByRole("button", { name: "다시 보내기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "다시 보낼까요?" });
  await expect(dialog).toContainText(/최초 발송 · 2026년 12월 10일.*오후 3:00/);
  await expect(dialog).toContainText("삭제된 학생 안내");
});

test("발송 시각이 없는 예약 건은 예약 시각을 구분해 표시한다", async ({ page }) => {
  const campaign = {
    ...deletedStudentCampaign,
    scheduledAt: "2026-12-11T01:30:00Z",
    sentAt: null,
    recipients: deletedStudentCampaign.recipients.map(item => ({ ...item, sentAt: null })),
  };
  await page.route(/\/api\/v1\/messages(\?.*)?$/, route => route.fulfill({
    json: { content: [campaign], page: 0, size: 20, totalElements: 1, totalPages: 1 },
  }));
  await page.goto("/messages");
  await loginAs(page, "관리자");
  await page.getByRole("tab", { name: /문자 기록/ }).click();
  await page.getByRole("button", { name: "다시 보내기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "다시 보낼까요?" });
  await expect(dialog).toContainText(/예약 시각 · 2026년 12월 11일.*오전 10:30/);
  await expect(dialog).not.toContainText("최초 발송");
});
