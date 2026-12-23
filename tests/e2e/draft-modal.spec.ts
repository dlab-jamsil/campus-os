import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installMessages } from "./support/messaging-follow-up-fixture";

for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
  for (const template of [false, true]) test(`${template ? "템플릿" : "공지"} 작성 중 닫기와 입력 위치 복귀 ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    if (template) await installMessages(page);
    await page.goto(template ? "/messages" : "/dashboard");
    await loginAs(page, "관리자");
    if (template) await page.getByRole("tab", { name: "템플릿", exact: true }).click();
    const open = page.getByRole("button", { name: template ? "템플릿 추가" : "공지 등록", exact: true });
    await open.click();
    const editor = page.getByRole("dialog", { name: template ? "새 템플릿" : "공지 등록" });
    const title = editor.getByLabel(template ? "이름" : "제목", { exact: true });
    await title.fill("안내");
    await title.fill("");
    await page.keyboard.press("Escape");
    await expect(editor).toHaveCount(0);
    await open.click();
    await title.fill("방학 안내");
    if (template) await editor.getByLabel("템플릿 종류").selectOption("ALIMTALK");
    const body = editor.getByLabel(template ? "알림톡 원문" : "내용");
    await body.fill("방학입니다.");
    await page.keyboard.press("Escape");
    const prompt = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
    await expect(prompt).toHaveAccessibleDescription("닫으면 입력한 내용이 사라져요.");
    const keep = prompt.getByRole("button", { name: "계속 작성" });
    const discard = prompt.getByRole("button", { name: "닫기" });
    await expect(keep).toBeFocused();
    await expect(discard).toBeInViewport();
    await expect(prompt.getByRole("button")).toHaveCount(2);
    await page.screenshot({ animations: "disabled", path: info.outputPath("confirm.png") });
    if (width >= 768) await expect(prompt).toHaveCSS("width", "440px");
    const [a, b] = await prompt.getByRole("button", { name: /^(계속 작성|닫기)$/ }).evaluateAll(buttons =>
      buttons.map(button => button.getBoundingClientRect().toJSON()),
    );
    expect(Math.abs(a.y - b.y) + Math.abs(a.height - b.height)).toBeLessThan(2);
    expect(a.x + a.width).toBeLessThan(b.x);
    if (width === 390) {
      expect(Math.min(a.height, b.height)).toBeGreaterThanOrEqual(44);
      expect(Math.min(a.width, b.width)).toBeGreaterThan((b.right - a.left) * 0.45);
      expect(b.right - a.left).toBeCloseTo(await keep.evaluate(button => button.parentElement!.clientWidth), 0);
    }
    await keep.click();
    await expect(body).toBeFocused();
    await expect(body).toHaveValue("방학입니다.");
    await editor.getByRole("button", { name: "닫기", exact: true }).click();
    await expect(keep).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(body).toBeFocused();
    const cancel = editor.getByRole("button", { name: "취소" });
    await cancel.scrollIntoViewIfNeeded();
    if (template) {
      const save = editor.getByRole("button", { name: "연결 저장" });
      const left = (await cancel.boundingBox())!;
      const right = (await save.boundingBox())!;
      expect(left.y).toBe(right.y);
      expect(left.height).toBe(right.height);
      expect(left.x + left.width).toBeLessThan(right.x);
    }
    await page.screenshot({ path: info.outputPath(`${template ? "template" : "notice"}-${width}.png`), animations: "disabled" });
    await cancel.click();
    await keep.click();
    await expect(body).toBeFocused();
    await page.mouse.click(2, 2);
    await discard.click();
    await expect(editor).toHaveCount(0);
    await expect(open).toBeFocused();
    await open.click();
    await expect(title).toHaveValue("");
    await page.keyboard.press("Escape");
    await expect(editor).toHaveCount(0);
  });
}

test("기존 템플릿을 수정하다가 원래 값으로 되돌리면 바로 닫힌다", async ({ page }) => {
  const mutations = await installMessages(page);
  await page.goto("/messages");
  await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  await page.getByRole("button", { name: "내용 수정", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "템플릿 수정" });
  const name = editor.getByLabel("이름", { exact: true });
  await expect(name).toHaveValue("수업 알림");
  await name.fill("새 수업 알림");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "계속 작성" }).click();
  await expect(name).toBeFocused();
  await expect(name).toHaveValue("새 수업 알림");
  await name.fill("수업 알림");
  await page.keyboard.press("Escape");
  await expect(editor).toHaveCount(0);
  expect(mutations).toHaveLength(0);
});
