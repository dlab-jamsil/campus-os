import type { Locator } from "@playwright/test";
import { expect, expectDialogFitsViewport, loginAs, test } from "./support/core-flow-fixture";

const ink = "rgb(20, 24, 31)";
const inkHover = "rgb(35, 42, 52)";
const brand = "rgb(208, 58, 24)";
const brandHover = "rgb(169, 52, 25)";

async function expectFocusOutline(button: Locator) {
  await expect(button).toHaveCSS("outline-color", "rgb(40, 120, 216)");
  await expect(button).toHaveCSS("outline-style", "solid");
  await expect(button).toHaveCSS("outline-width", "2px");
}

async function expectButton(button: Locator, background: string, minHeight = 40, color = "rgb(255, 255, 255)") {
  await expect(button).toBeVisible();
  await expect(button).toHaveCSS("background-color", background);
  await expect(button).toHaveCSS("color", color);
  await expect(button).toHaveCSS("border-radius", "6px");
  // A modal's translate animation can make a 44px button's reported rect
  // fractionally smaller. Measure after its ancestors finish entering.
  await button.evaluate(async element => {
    const animations: Animation[] = [];
    for (let current: Element | null = element; current; current = current.parentElement) {
      animations.push(...current.getAnimations());
    }
    await Promise.all(animations.map(animation => animation.finished));
  });
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(minHeight);
  const appearance = await button.evaluate(element => {
    const style = getComputedStyle(element);
    const luminance = (color: string) => {
      const c = color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map(value => {
        const channel = value / 255;
        return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
      });
      return c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
    };
    const [fg, bg] = [luminance(style.color), luminance(style.backgroundColor)];
    // The mobile hit area extends beyond the border. Check the visible icon itself.
    const icon = element.querySelector("svg:only-child")?.getBoundingClientRect();
    const bounds = element.getBoundingClientRect();
    const fits = icon ? icon.left >= bounds.left && icon.right <= bounds.right && icon.top >= bounds.top && icon.bottom <= bounds.bottom : element.scrollWidth <= element.clientWidth;
    return { contrast: (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05), fits };
  });
  expect(appearance.contrast).toBeGreaterThanOrEqual(4.5);
  expect(appearance.fits).toBe(true);
}

async function expectAligned(first: Locator, second: Locator, stacked = false) {
  // Read both rects in one browser task: a shared modal animation can advance
  // between separate boundingBox calls even when the buttons are aligned.
  const secondElement = await second.elementHandle();
  expect(secondElement).not.toBeNull();
  const [a, b] = await first.evaluate((element, other) => [
    element.getBoundingClientRect().toJSON(), other!.getBoundingClientRect().toJSON(),
  ], secondElement);
  await secondElement!.dispose();
  expect(Math.abs(a.height - b.height)).toBeLessThanOrEqual(1);
  if (stacked) {
    expect(Math.abs(a.x - b.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
    expect(b.y - a.y - a.height).toBeCloseTo(12, 0);
  } else {
    expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
    expect(b.x - a.x - a.width).toBeGreaterThanOrEqual(8);
  }
}

test("일반·아이콘 주 버튼은 먹색이고 명시한 브랜드 변형만 오렌지다", async ({ page, hasTouch }) => {
  await page.goto("/contests"); await loginAs(page, "관리자");
  // 실제 공용 CSS를 읽는 primitive fixture. 제품 소비자의 강조 작업은 여기서 고르지 않는다.
  await page.evaluate(() => {
    const fixture = document.createElement("section");
    fixture.id = "button-contract";
    fixture.style.cssText = "position:fixed;inset:80px 24px auto;z-index:10000;background:white;padding:24px;display:flex;gap:16px";
    for (const [label, className] of [
      ["기본 저장", "primary-button"], ["브랜드 작업", "primary-button button-brand"],
      ["기본 아이콘", "icon-button icon-button-primary"], ["브랜드 아이콘", "icon-button icon-button-primary button-brand"],
    ]) {
      const button = document.createElement("button");
      button.className = className; button.type = "button"; button.setAttribute("aria-label", label);
      if (className.includes("icon-button")) button.innerHTML = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><path d="M8 2v12M2 8h12" stroke="currentColor"/></svg>';
      else button.textContent = label;
      button.dataset.activations = "0";
      button.onclick = () => { button.dataset.activations = String(Number(button.dataset.activations) + 1); };
      fixture.append(button);
    }
    document.body.append(fixture);
  });
  const buttons = page.locator("#button-contract button");
  await expectButton(buttons.first(), ink);
  await buttons.first().focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  for (let index = 0; index < 4; index++) {
    const button = buttons.nth(index);
    await expect(button).toBeFocused();
    await expectFocusOutline(button);
    await expectButton(button, index % 2 ? brand : ink);
    await button.hover();
    await expectButton(button, hasTouch ? (index % 2 ? brand : ink) : (index % 2 ? brandHover : inkHover));
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("data-activations", "1");
    await page.mouse.move(0, 0);
    await page.keyboard.press("Tab");
  }
  for (let index = 0; index < 4; index++) {
    const button = buttons.nth(index);
    await button.evaluate(element => { (element as HTMLButtonElement).disabled = true; });
    await expect(button).toBeDisabled();
    await expect(button).toHaveCSS("cursor", "not-allowed");
    await expect(button).toHaveCSS("opacity", index < 2 ? "0.55" : "0.48");
    await button.click({ force: true });
    await expect(button).toHaveAttribute("data-activations", "1");
  }
});

for (const width of [1280, 390]) test.describe(`${width}px 기본 주 버튼`, () => {
  test.use({ viewport: { width, height: width === 390 ? 844 : 720 }, hasTouch: width === 390 });
  const minHeight = width === 390 ? 44 : 40;

  test("대회는 학생 신청과 초안 저장 중 현재 핵심 작업 하나만 강조한다", async ({ page }, testInfo) => {
    await page.goto("/contests"); await loginAs(page, "관리자");
    const create = page.getByRole("button", { name: "새 대회", exact: true });
    const register = page.getByRole("button", { name: "학생 신청·수상 등록", exact: true });
    await expectButton(register, ink, minHeight);
    await expect(create).toHaveText("새 대회");
    await expect(create).toHaveClass(/ghost-button/);
    const official = page.getByRole("link", { name: "공식 일정 확인" });
    await expect(official).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(official).toHaveCSS("color", ink);
    expect((await official.boundingBox())!.height).toBeGreaterThanOrEqual(minHeight);
    await page.screenshot({ path: testInfo.outputPath("contests.png") });
    if (width === 390) await create.tap();
    else { await create.focus(); await page.keyboard.press("Enter"); }
    const save = page.getByRole("button", { name: "초안 저장", exact: true });
    await save.scrollIntoViewIfNeeded(); await page.mouse.move(0, 0);
    await expectButton(save, ink, minHeight);
    await expect(register).toHaveCount(0);
    await expect(create).toHaveClass(/ghost-button/);
    await expectAligned(page.getByRole("button", { name: "취소", exact: true }), save, width === 390);
    await page.screenshot({ path: testInfo.outputPath("contest-save.png") });
    await save.focus(); await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toContainText("모두 입력해 주세요");
    await expect(page.getByRole("heading", { name: "새 대회 작성 중" })).toBeVisible();
    await page.getByRole("button", { name: "취소", exact: true }).click();
    await page.mouse.move(0, 0);
    await expectButton(register, ink, minHeight);
  });

  test("과정의 저장 모달은 먹색이고 위험 확인과 키보드 동작은 보존한다", async ({ page }, testInfo) => {
    await page.goto("/curriculum?view=catalog"); await loginAs(page, "관리자");
    await page.getByRole("tab", { name: "로드맵 편집" }).click();
    await expectButton(page.getByRole("button", { name: "과정 추가", exact: true }), ink, minHeight);
    const addTrack = page.getByRole("button", { name: "트랙 추가", exact: true });
    await expect(addTrack).toBeVisible();
    await expect(addTrack).not.toHaveCSS("background-color", ink);
    expect((await addTrack.boundingBox())!.height).toBeGreaterThanOrEqual(minHeight);
    await page.screenshot({ path: testInfo.outputPath("curriculum.png") });
    await page.getByRole("tab", { name: "과정 목록" }).click();
    const edit = page.getByRole("button", { name: "Python C1 수정", exact: true });
    if (width === 390) await edit.tap();
    else { await edit.focus(); await page.keyboard.press("Enter"); }
    const dialog = page.getByRole("dialog", { name: "과정 수정" });
    await expectDialogFitsViewport(page, dialog);
    const save = dialog.getByRole("button", { name: "저장", exact: true });
    await save.scrollIntoViewIfNeeded(); await page.mouse.move(0, 0);
    await expectButton(save, ink, minHeight);
    await expectAligned(dialog.getByRole("button", { name: "취소", exact: true }), save);
    await page.screenshot({ path: testInfo.outputPath("course-save.png") });
    await page.keyboard.press("Escape"); await expect(edit).toBeFocused();
    await page.getByRole("button", { name: "Python C1 더보기", exact: true }).click();
    const deactivate = page.getByRole("button", { name: "Python C1 보관", exact: true });
    await deactivate.focus(); await page.keyboard.press("Enter");
    const confirmation = page.getByRole("dialog", { name: "과정을 보관할까요?" });
    const cancel = confirmation.getByRole("button", { name: "취소", exact: true });
    const confirm = confirmation.getByRole("button", { name: "보관", exact: true });
    await expect(cancel).toBeFocused();
    await expectButton(confirm, "rgb(255, 247, 246)", minHeight, "rgb(143, 45, 37)");
    await expectAligned(cancel, confirm);
    await page.keyboard.press("Tab"); await expect(confirm).toBeFocused();
    await expectFocusOutline(confirm);
    await page.screenshot({ path: testInfo.outputPath("course-confirm.png") });
    await page.keyboard.press("Escape"); await expect(deactivate).toBeFocused();
  });
});
