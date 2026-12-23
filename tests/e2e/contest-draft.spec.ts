import { expect, expectDialogFitsViewport, loginAs, test } from "./support/core-flow-fixture";

for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
  test(`대회 수정 중 새 초안으로 전환해도 기존 대회를 변경하지 않는다 (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/contests");
    await loginAs(page, "관리자");
    const list = page.getByRole("navigation", { name: "대회 선택" });
    const original = list.getByRole("group", { name: "NYPC", exact: true });
    await original.getByRole("button", { name: /NYPC/ }).click();
    await expect(original).toContainText("참가 2명");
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
    await expect(page.getByRole("button", { name: "수정 내용 저장" })).toBeVisible();
    await expect(page.getByText("필수 항목을 확인한 뒤 저장하세요.")).toBeVisible();
    await name.fill("저장하지 않은 수정");
    await create.click();
    const dialog = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
    await expect(dialog.getByRole("button", { name: "계속 작성", exact: true })).toBeFocused();
    await expect(dialog).toContainText("이동하면 입력한 내용이 사라져요.");
    await expectDialogFitsViewport(page, dialog);
    const [cancel, discard] = await dialog.getByRole("button", { name: /^(계속 작성|이동하기)$/ }).evaluateAll(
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
    await dialog.getByRole("button", { name: "이동하기", exact: true }).click();
    await expect(page.getByRole("heading", { name: "새 대회 작성 중" })).toBeVisible();

    await expect(name).toBeFocused();
    for (const [label, value] of Object.entries({
      대회명: "새 대회 예시", 주최: "가상 주최", 요약: "코딩 대회", "추천 대상": "중학생",
      "공식 URL": "https://example.com/contest", "주요 일정과 절차": "접수", "준비 체크리스트": "신청서",
    })) {
      const field = page.getByLabel(label, { exact: true });
      await expect(field).toHaveValue("");
      await field.fill(value);
    }
    await edit.click();
    await dialog.getByRole("button", { name: "계속 작성", exact: true }).click();
    await expect(name).toHaveValue("새 대회 예시");
    await page.getByRole("button", { name: "초안 저장" }).click();
    await expect(page.getByRole("heading", { name: "새 대회 예시", exact: true })).toBeVisible();
    expect(writes).toEqual(["POST /api/v1/contests"]);
    await expect(original).toContainText("참가 2명");
    expect(await original.innerText()).toBe(before);

    for (const trigger of [edit, create]) {
      await trigger.click();
      await name.fill("취소할 내용");
      await page.getByRole("button", { name: "취소", exact: true }).click();
      await dialog.getByRole("button", { name: "닫기", exact: true }).click();
      await expect(trigger).toBeFocused();
    }
  });
}
