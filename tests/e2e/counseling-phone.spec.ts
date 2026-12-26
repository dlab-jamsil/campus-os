import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

for (const width of [1280, 768, 390]) {
  test(`${width}px 상담 보호자 번호는 요청할 때만 보이고 다른 상담에서 초기화된다`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    await installAuthMock(page);
    let calls = 0;
    const phone = ["010", "0000", "1234"].join("");
    await page.route("**/consultation-leads/31/contact-reveal", route => {
      expect(route.request().method()).toBe("POST");
      if (++calls === 1) return route.fulfill({ status: 403, json: { code: "FORBIDDEN" } });
      return route.fulfill({ json: { leadId: 31, phone } });
    });
    await page.goto("/counseling");
    await loginAs(page, "관리자");
    if (width <= 900) await page.locator(".selected-row").first().click();
    const card = page.getByRole("region", { name: "보호자 정보" });
    await expect(card).toContainText("010-****-1234");
    expect(calls).toBe(0);
    await card.getByText("번호 보기").press("Enter");
    await expect(card.getByRole("alert")).toContainText("권한");
    await card.getByText("다시 시도").click();
    await expect(card.getByRole("link")).toHaveAttribute("href", "tel:" + phone);
    expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await card.screenshot({ path: info.outputPath("contact.png") });
    await card.getByText("번호 가리기").click();
    await expect(card.getByRole("link")).toHaveCount(0);
    if (width === 1280) {
      await card.getByText("번호 보기").click();
      await expect(card.getByRole("link")).toBeVisible();
      await page.getByRole("button", { name: /상담학생/ }).nth(1).click();
      await expect(card).toContainText("010-****-5678");
      await expect(card.getByRole("link")).toHaveCount(0);
    }
  });
}
