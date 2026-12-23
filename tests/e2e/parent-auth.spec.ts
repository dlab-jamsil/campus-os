import { expect, test } from "@playwright/test";
import { installParentMock, parentTestKey } from "./support/parent-fixture";

const entry = "/parent#key=" + parentTestKey;
for (const width of [1280, 768, 390]) {
  test(width + "px 만료된 인증번호는 새 발송 접수 후 비우고 다음 번호의 앞 0을 보존한다", async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    const { state, calls } = await installParentMock(page);
    state.verifyStatus = 202;
    await page.goto(entry);
    const field = page.getByLabel("알림톡 인증번호");
    await expect(field).toBeVisible();
    await expect(page.getByLabel(/휴대폰|학생 이름/)).toHaveCount(0);
    await expect(page.getByRole("checkbox")).not.toBeChecked();
    expect(calls).toHaveLength(0);
    await field.fill("0012");
    await field.press("Enter");
    await expect(page.getByRole("status")).toContainText("만료");
    await expect(field).toHaveValue("");
    await expect(field).toBeFocused();
    const resend = page.getByRole("button", { name: /새 번호 요청까지/ });
    await expect(resend).toBeDisabled();
    const submit = page.getByRole("button", { name: "확인하고 들어가기" });
    const a = (await submit.boundingBox())!, b = (await resend.boundingBox())!;
    expect(a.height).toBeGreaterThanOrEqual(44);
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.x).toBe(a.x);
    expect(b.y).toBeGreaterThan(a.y + a.height);
    expect(b.x + b.width).toBeLessThanOrEqual(width);
    if (process.env.PARENT_SHOTS) await page.screenshot({ path: process.env.PARENT_SHOTS + "/153-entry-" + width + ".png" });
    state.verifyStatus = 200;
    await field.fill("000123");
    await submit.click();
    await expect(page.getByRole("heading", { name: "홈", exact: true })).toBeVisible();
    expect(calls.filter(c => c.path.endsWith("/challenges"))).toHaveLength(2);
    expect(calls.filter(c => c.path.endsWith("/link-codes/verify")).map(c => c.body)).toEqual(
      ["0012", "000123"].map(code => ({ linkToken: parentTestKey, challengeToken: "test-challenge", code, remember: false })));
  });
}

test("직접 재요청 후 중복 발송을 막고 동의한 기기만 다시 입장한 뒤 해제한다", async ({ page }) => {
  const { state, calls } = await installParentMock(page);
  await page.goto(entry);
  await page.getByRole("button", { name: "새 인증번호 요청하기" }).click();
  await expect(page.getByRole("status")).toContainText("접수");
  await expect(page.getByRole("button", { name: /새 번호 요청까지/ })).toBeDisabled();
  expect(calls.map(c => c.body)).toEqual([{ linkToken: parentTestKey }]);
  await page.getByRole("checkbox").check();
  await page.getByLabel("알림톡 인증번호").fill("0012");
  await page.getByRole("button", { name: "확인하고 들어가기" }).click();
  await page.waitForFunction(() => localStorage.getItem("campus-os.parent.individual"));
  state.deviceStatus = 200;
  await page.reload();
  await expect(page.getByRole("heading", { name: "홈", exact: true })).toBeVisible();
  expect(calls.find(c => c.path.endsWith("/link-devices/session"))?.body).toEqual({ linkToken: parentTestKey });
  await page.getByRole("button", { name: "확인 마치기" }).click();
  await page.getByRole("button", { name: /기기 기억 삭제/ }).click();
  await expect(page.getByText(/자녀 연결을 해제했어요/)).toBeVisible();
  expect(calls.at(-1)?.path).toBe("/api/v1/parent/link-devices/forget");
});

test("다른 자녀 링크에는 기억한 기기를 적용하지 않고 기기 인증 실패 시 번호 입력으로 돌아간다", async ({ page }) => {
  const { calls } = await installParentMock(page);
  await page.goto(entry);
  await page.getByRole("checkbox").check();
  await page.getByLabel("알림톡 인증번호").fill("0012");
  await page.getByRole("button", { name: "확인하고 들어가기" }).click();
  await page.waitForFunction(() => localStorage.getItem("campus-os.parent.individual"));
  await page.goto("/parent#key=" + "n".repeat(43));
  await expect(page.getByLabel("알림톡 인증번호")).toBeVisible();
  const failed = page.waitForResponse(r => r.url().endsWith("/link-devices/session") && r.status() === 401);
  await page.goto("/parent/home#key=" + parentTestKey);
  await failed;
  await expect(page.getByLabel("알림톡 인증번호")).toBeVisible();
  expect(calls.filter(c => c.path.endsWith("/link-devices/session")).map(c => c.body)).toEqual([{ linkToken: parentTestKey }]);
  expect(calls.some(c => c.path.endsWith("/resend"))).toBe(false);
});
