import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installMessages } from "./support/messaging-follow-up-fixture";

test.use({ timezoneId: "Asia/Seoul" });

for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1280, height: 720 }]) {
  test(`${viewport.width}px 문자 초안을 유지하고 예약 시각이 지나면 다시 선택한다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const mutations = await installMessages(page);
    await page.goto("/messages");
    await loginAs(page, "관리자");
    const title = page.getByLabel("제목", { exact: true });
    const content = page.getByRole("textbox", { name: "발송 내용" });
    const student = page.getByRole("list", { name: "발송 대상 학생" }).getByRole("checkbox").first();
    const schedule = page.getByLabel("예약 시각");
    const compose = page.getByRole("tab", { name: "새 발송" });
    const preview = page.getByRole("button", { name: "발송 내용 확인" });
    const send = page.getByRole("button", { name: "예약하기" });
    await student.check();
    await title.fill("학기 공지");
    await content.fill("개강은 월요일입니다.");
    await page.clock.install({ time: new Date("2030-01-01T05:58:00+09:00") });
    await page.clock.pauseAt(new Date("2030-01-01T05:59:00+09:00"));
    await schedule.fill("2030-01-01T06:00");
    await page.getByRole("tab", { name: /문자 기록/ }).click();
    await expect(title).toBeHidden();
    await compose.press("Enter");
    await expect(title).toHaveValue("학기 공지");
    await expect(content).toHaveValue("개강은 월요일입니다.");
    await expect(student).toBeChecked();
    await expect(schedule).toHaveValue("2030-01-01T06:00");
    await preview.click();
    await expect(send).toBeEnabled();
    await send.focus();
    await page.clock.fastForward(60_000);
    await expect(schedule).toBeFocused();
    await expect(page.getByRole("region", { name: "발송 전 확인" })).toHaveCount(0);
    await expect(preview).toBeDisabled();
    await expect(schedule).toHaveAccessibleDescription(/현재보다 늦은 예약 시각/);
    const error = page.getByText(/현재보다 늦은 예약 시각/);
    await error.scrollIntoViewIfNeeded();
    const box = (await error.boundingBox())!;
    const input = (await schedule.boundingBox())!;
    expect(box.y - input.y - input.height).toBeGreaterThanOrEqual(0);
    expect(box.y - input.y - input.height).toBeLessThanOrEqual(10);
    await expect(page.getByText(/^확인하려면 채워 주세요/)).toHaveCount(0);
    expect(box.y + box.height).toBeLessThanOrEqual((await preview.boundingBox())!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await page.screenshot({ path: test.info().outputPath("expired.png") });

    // Move wall time without firing the timer to exercise the submit guard.
    await schedule.fill("2030-01-01T06:01");
    await preview.click();
    await expect(send).toBeEnabled();
    await send.evaluate(button => {
      Date.now = () => Date.parse("2030-01-01T06:02:00+09:00");
      (button as HTMLButtonElement).click();
    });
    await expect(page.getByRole("region", { name: "발송 전 확인" })).toHaveCount(0);
    await expect(preview).toBeDisabled();
    expect(mutations).toHaveLength(0);

    await schedule.fill("2030-01-01T06:05");
    await preview.click();
    await send.click();
    await expect(compose).toHaveAttribute("aria-selected", "false");
    expect(mutations.map(item => item.body.scheduledAt)).toEqual(["2029-12-31T21:05:00.000Z"]);
    await compose.click();
    await expect(title).toHaveValue("");
    await expect(content).toHaveValue("");
    await expect(student).not.toBeChecked();
    await expect(schedule).toHaveValue("");
  });
}
