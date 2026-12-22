import { expect, loginAs, test } from "./support/core-flow-fixture";

for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
  test(`대회 수정 중 새 초안으로 전환해도 기존 대회를 변경하지 않는다 (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/contests");
    await loginAs(page, "관리자");
    const list = page.getByRole("navigation", { name: "대회 선택" });
    const original = list.getByRole("group", { name: "NYPC", exact: true });
    await original.getByRole("button", { name: /NYPC/ }).click();
    const before = await original.innerText();
    const writes: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (/^\/api\/v1\/contests(\/\d+)?$/.test(path) && request.method() !== "GET") {
        writes.push(`${request.method()} ${path}`);
      }
    });

    const create = page.getByRole("button", { name: "새 대회", exact: true });
    const edit = page.getByRole("button", { name: "선택 대회 수정" });
    await edit.click();
    const name = page.getByLabel("대회명", { exact: true });
    await name.fill("저장하지 않은 수정");
    await create.click();
    const dialog = page.getByRole("dialog", { name: "작성한 내용을 버릴까요?" });
    await expect(dialog.getByRole("button", { name: "취소" })).toBeFocused();
    // Read both buttons in the same animation frame while the dialog opens.
    const [cancel, discard] = await dialog.getByRole("button", { name: /^(취소|버리기)$/ }).evaluateAll(
      (buttons) => buttons.map((button) => button.getBoundingClientRect().toJSON())
    );
    expect(cancel.top).toBe(discard.top);
    expect(cancel.height).toBe(discard.height);
    expect(cancel.right).toBeLessThan(discard.left);
    expect(cancel.left).toBeGreaterThanOrEqual(0);
    expect(discard.right).toBeLessThanOrEqual(width);
    await page.keyboard.press("Escape");
    await expect(name).toHaveValue("저장하지 않은 수정");
    await create.click();
    await dialog.getByRole("button", { name: "버리기" }).click();
    await expect(page.getByRole("heading", { name: "새 대회 초안" })).toBeVisible();

    for (const [label, value] of Object.entries({
      대회명: "새 대회 예시", 주최: "가상 주최", 요약: "코딩 대회", "추천 대상": "중학생",
      "공식 URL": "https://example.com/contest", "주요 일정과 절차": "접수", "준비 체크리스트": "신청서",
    })) {
      const field = page.getByLabel(label, { exact: true });
      await expect(field).toHaveValue("");
      await field.fill(value);
    }
    await edit.click();
    await dialog.getByRole("button", { name: "취소" }).click();
    await expect(name).toHaveValue("새 대회 예시");
    await page.getByRole("button", { name: "초안 저장" }).click();
    await expect(page.getByRole("heading", { name: "새 대회 예시", exact: true })).toBeVisible();
    expect(writes).toEqual(["POST /api/v1/contests"]);
    expect(await original.innerText()).toBe(before);
  });
}
