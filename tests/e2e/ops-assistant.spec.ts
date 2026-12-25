import { mkdir } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, loginWithCredentials, test, type AuthMockOptions } from "./support/core-flow-fixture";
import { actionCard, assistantTurn, installOpsAssistant, proposal, type OpsAssistantMockOptions } from "./support/ops-assistant-mock";

// 모의 서버의 오늘은 2026-08-22(토)다. 이름은 모두 가상이다.
const today = "2026-08-22";
const shotDir = process.env.OPS_ASSISTANT_SHOTS;

async function open(page: Page, options: OpsAssistantMockOptions = {}, auth: AuthMockOptions = {}, account: "관리자" | "staff" = "관리자") {
  await page.clock.setFixedTime(new Date(`${today}T01:30:00Z`));
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, auth);
  const calls = await installOpsAssistant(page, options);
  await page.goto(`/attendance?date=${today}`);
  if (account === "staff") await loginWithCredentials(page, "staff"); else await loginAs(page, account);
  return { mock, calls };
}

const entry = (page: Page) => page.getByRole("button", { name: "운영 도우미", exact: true });
const panel = (page: Page) => page.getByRole("dialog", { name: "운영 도우미" });
const input = (page: Page) => panel(page).getByRole("textbox", { name: "운영 도우미에게 보낼 메시지" });

async function ask(page: Page, text: string) {
  await input(page).fill(text);
  await input(page).press("Enter");
}

const capture = async (page: Page, name: string) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (!shotDir) return;
  await mkdir(shotDir, { recursive: true });
  await page.screenshot({ path: `${shotDir}/236-${name}-${page.viewportSize()!.width}.png`, animations: "disabled" });
};

for (const [width, height] of [[1280, 720], [768, 1024], [390, 844]] as const) {
  test(`첫 사용 안내를 확인하고 결석 예정을 미리보기로 확인해 등록한다 ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const { mock, calls } = await open(page, { status: { enabled: true, noticeAcknowledged: false }, replies: [proposal({ reason: "가족 여행" })] });
    await expect(entry(page)).toBeVisible();
    // 상단 바의 알림 버튼과 같은 줄, 같은 높이에 놓인다.
    const entryBox = (await entry(page).boundingBox())!;
    const bellBox = (await page.getByRole("button", { name: "알림", exact: true }).boundingBox())!;
    expect(Math.abs((entryBox.y + entryBox.height / 2) - (bellBox.y + bellBox.height / 2))).toBeLessThanOrEqual(2);
    expect(entryBox.height).toBeGreaterThanOrEqual(width <= 900 ? 44 : 40);
    // 제목과 겹치지 않는다.
    const titleBox = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
    expect(titleBox.x + titleBox.width).toBeLessThanOrEqual(entryBox.x);
    await capture(page, "entry");

    await entry(page).click();
    await expect(panel(page).getByRole("heading", { name: "쓰기 전에 확인해 주세요" })).toBeVisible();
    await expect(panel(page).getByRole("button", { name: "확인했어요" })).toBeFocused();
    await capture(page, "notice");
    await panel(page).getByRole("button", { name: "확인했어요" }).click();
    await expect(input(page)).toBeFocused();
    expect(calls.acknowledgements).toEqual([{ noticeVersion: 3 }]);

    await ask(page, "가상바다 다음 주 토요일 결석 예정, 가족 여행");
    const card = panel(page).getByRole("article", { name: "가상바다 학생을 결석 예정으로 등록할까요?" });
    await expect(card).toContainText("8/29(토) 10:00");
    await expect(card).toContainText("사유 가족 여행");
    // Enter로 바로 실행되지 않도록 초점은 취소에 있다.
    await expect(card.getByRole("button", { name: "취소" })).toBeFocused();
    expect(calls.messages).toHaveLength(1);
    expect(calls.messages[0]).toEqual({ clientMessageId: expect.stringMatching(/^[0-9a-f-]{36}$/), text: "가상바다 다음 주 토요일 결석 예정, 가족 여행" });
    expect(calls.confirms).toEqual([]);

    // 두 버튼은 같은 줄·같은 높이이고 터치 너비에서는 44px 이상이다.
    const cancelBox = (await card.getByRole("button", { name: "취소" }).boundingBox())!;
    const confirmBox = (await card.getByRole("button", { name: "결석 예정 등록" }).boundingBox())!;
    expect(Math.abs(cancelBox.y - confirmBox.y)).toBeLessThanOrEqual(1);
    expect(cancelBox.height).toBe(confirmBox.height);
    expect(confirmBox.height).toBeGreaterThanOrEqual(width <= 900 ? 44 : 40);
    const dialogBox = (await panel(page).boundingBox())!;
    expect(dialogBox.x + dialogBox.width).toBeLessThanOrEqual(width + 0.5);
    await capture(page, "preview");

    const before = mock.getAttendanceRequestCount(today);
    await card.getByRole("button", { name: "결석 예정 등록" }).click();
    await expect(card.getByText("결석 예정으로 등록했어요.")).toBeVisible();
    await expect(card.getByRole("button", { name: "결석 예정 등록" })).toHaveCount(0);
    expect(calls.confirms).toEqual([{ actionId: expect.any(String), body: { clientRequestId: expect.stringMatching(/^[0-9a-f-]{36}$/) } }]);
    // 확인이 실행되면 출결 명단을 다시 읽는다.
    await expect.poll(() => mock.getAttendanceRequestCount(today)).toBeGreaterThan(before);
    await capture(page, "executed");

    await card.getByRole("link", { name: "출결 화면에서 보기" }).click();
    await expect(panel(page)).toBeHidden();
    await expect(page).toHaveURL(/\/attendance\?date=2026-08-29$/);
  });
}

test("동명이인은 키보드만으로 후보를 고르고 확인한다", async ({ page }) => {
  const { calls } = await open(page, { replies: [
    { turn: assistantTurn({ text: "같은 이름의 학생이 여러 명입니다. 아래에서 학생을 골라 주세요.", choices: { choiceSetId: "cs-1", handle: "학생#1", options: [
      { optionKey: "a", label: "가상바다 · 초4 · 파이썬 기초 토 10:00" },
      { optionKey: "b", label: "가상바다 · 중1 · 파이썬 심화 토 13:00" },
    ] } }) },
    proposal({ title: "가상바다(중1 · 파이썬 심화) 학생을 결석 예정으로 등록할까요?" }),
  ] });
  await entry(page).focus();
  await page.keyboard.press("Enter");
  await expect(input(page)).toBeFocused();
  await page.keyboard.type("가상바다 다음 주 토요일 결석 예정");
  await page.keyboard.press("Enter");

  const choices = panel(page).getByRole("group", { name: "학생 선택" });
  await expect(choices.getByRole("button", { name: "가상바다 · 초4 · 파이썬 기초 토 10:00" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(choices.getByRole("button", { name: "가상바다 · 중1 · 파이썬 심화 토 13:00" })).toBeFocused();
  await capture(page, "choices");
  await page.keyboard.press("Enter");
  expect(calls.messages[1]).toEqual({ clientMessageId: expect.any(String), selection: { choiceSetId: "cs-1", optionKey: "b" } });
  expect(calls.messages[1].clientMessageId).not.toBe(calls.messages[0].clientMessageId);

  const card = panel(page).getByRole("article", { name: "가상바다(중1 · 파이썬 심화) 학생을 결석 예정으로 등록할까요?" });
  await expect(card.getByRole("button", { name: "취소" })).toBeFocused();
  // 고른 뒤에는 다른 후보를 다시 누를 수 없다.
  await expect(choices.getByRole("button", { name: /초4/ })).toBeDisabled();
  await expect(choices.getByRole("button", { name: /중1/ })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Tab");
  await expect(card.getByRole("button", { name: "결석 예정 등록" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(card.getByText("결석 예정으로 등록했어요.")).toBeVisible();
  expect(calls.confirms).toHaveLength(1);
});

test("취소하면 아무것도 실행하지 않는다", async ({ page }) => {
  const { calls } = await open(page, { replies: [proposal()] });
  await entry(page).click();
  await ask(page, "가상바다 다음 주 토요일 결석 예정");
  const card = panel(page).getByRole("article", { name: "가상바다 학생을 결석 예정으로 등록할까요?" });
  await card.getByRole("button", { name: "취소" }).press("Enter");
  await expect(card.getByText("실행하지 않았어요.")).toBeVisible();
  await expect(card.locator('[data-status="취소함"]')).toBeVisible();
  expect(calls.cancels).toHaveLength(1);
  expect(calls.confirms).toEqual([]);
});

test("확인 사이에 대상이 바뀌면 새 미리보기로 다시 확인한다", async ({ page }) => {
  const fresh = actionCard({ description: "파이썬 기초 · 토요 파이썬 10:00 · 8/29(토) 11:00\n당일 출결 화면에 결석 예정으로 표시됩니다. 보강과 보호자 알림은 실제 결석을 기록할 때 생깁니다.", startsAt: "11:00" });
  const { calls } = await open(page, { replies: [proposal()], confirms: [{ status: 409, stale: fresh }] });
  await entry(page).click();
  await ask(page, "가상바다 다음 주 토요일 결석 예정");
  const cards = panel(page).getByRole("article", { name: "가상바다 학생을 결석 예정으로 등록할까요?" });
  await cards.first().getByRole("button", { name: "결석 예정 등록" }).click();

  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("새 내용으로 다시 확인해 주세요.");
  await expect(cards.first().locator('[data-status="다시 확인 필요"]')).toBeVisible();
  await expect(cards.first().getByRole("button")).toHaveCount(0);
  await expect(cards.nth(1)).toContainText("8/29(토) 11:00");
  await expect(cards.nth(1).getByRole("button", { name: "취소" })).toBeFocused();
  await capture(page, "stale");
  await cards.nth(1).getByRole("button", { name: "결석 예정 등록" }).click();
  await expect(cards.nth(1).getByText("결석 예정으로 등록했어요.")).toBeVisible();
  expect(calls.confirms.map(call => call.actionId)).toEqual([expect.any(String), String(fresh.id)]);
  expect(calls.confirms[0].actionId).not.toBe(calls.confirms[1].actionId);
});

test("만료된 미리보기는 실행하지 않고 다시 요청하도록 안내한다", async ({ page }) => {
  const { calls } = await open(page, { replies: [proposal()], confirms: [{ status: 410, code: "ASSISTANT_ACTION_EXPIRED" }] });
  await entry(page).click();
  await ask(page, "가상바다 다음 주 토요일 결석 예정");
  const card = panel(page).getByRole("article", { name: "가상바다 학생을 결석 예정으로 등록할까요?" });
  await card.getByRole("button", { name: "결석 예정 등록" }).click();
  await expect(card).toContainText("확인할 수 있는 시간이 지났어요. 필요하면 다시 요청해 주세요.");
  await expect(card.locator('[data-status="만료"]')).toBeVisible();
  await expect(card.getByRole("button")).toHaveCount(0);
  expect(calls.confirms).toHaveLength(1);
});

test("사용 한도를 넘으면 서버 안내와 출결 화면 링크를 보여 준다", async ({ page }) => {
  await open(page, { replies: [{ turn: assistantTurn({ text: "도우미 사용 한도를 넘었습니다. 출결 화면에서 처리해 주세요.", errorCode: "ASSISTANT_LIMIT_EXCEEDED", fallbackLink: "/attendance" }) }] });
  await entry(page).click();
  await ask(page, "가상바다 출결 알려 줘");
  await expect(panel(page).getByText("도우미 사용 한도를 넘었습니다. 출결 화면에서 처리해 주세요.")).toBeVisible();
  await expect(panel(page).getByRole("link", { name: "출결 화면 열기" })).toHaveAttribute("href", "/attendance");
});

test("응답이 늦어 실패한 메시지는 같은 ID로 다시 보낸다", async ({ page }) => {
  const { calls } = await open(page, { replies: [{ status: 409, code: "ASSISTANT_TURN_IN_PROGRESS" }, proposal()] });
  await entry(page).click();
  await ask(page, "가상바다 다음 주 토요일 결석 예정");
  await expect(panel(page).getByText("앞의 요청을 아직 처리하고 있어요. 잠시 뒤 다시 보내 주세요.")).toBeVisible();
  await panel(page).getByRole("button", { name: "다시 보내기" }).click();
  await expect(panel(page).getByRole("article", { name: "가상바다 학생을 결석 예정으로 등록할까요?" })).toBeVisible();
  expect(calls.messages).toHaveLength(2);
  expect(calls.messages[1].clientMessageId).toBe(calls.messages[0].clientMessageId);
});

test("대화 중 권한이 없어지면 입력을 막고 출결 화면으로 안내한다", async ({ page }) => {
  await open(page, { replies: [{ status: 403, code: "ASSISTANT_DISABLED" }] });
  await entry(page).click();
  await ask(page, "가상바다 다음 주 토요일 결석 예정");
  await expect(panel(page).getByRole("alert").filter({ hasText: "운영 도우미가 꺼져 있어요." })).toBeVisible();
  await expect(input(page)).toHaveCount(0);
  await expect(panel(page).getByRole("link", { name: "출결 화면 열기" })).toBeVisible();
});

test("캠퍼스 설정이 기본값(꺼짐)이면 입구를 숨긴다", async ({ page }) => {
  const { calls } = await open(page, { status: { enabled: false, noticeAcknowledged: false } });
  await expect(page.getByRole("button", { name: "알림", exact: true })).toBeVisible();
  await expect.poll(() => calls.status).toBe(1);
  await expect(entry(page)).toHaveCount(0);
});

test("출결 권한이 없는 직원과 강사에게는 입구가 없고 상태도 묻지 않는다", async ({ page }) => {
  const { calls } = await open(page, {}, { capabilities: [] }, "staff");
  await expect(page.getByRole("button", { name: "알림", exact: true })).toBeVisible();
  await expect(entry(page)).toHaveCount(0);
  expect(calls.status).toBe(0);
});

test("출결 권한이 있는 직원은 도우미를 쓴다", async ({ page }) => {
  const { calls } = await open(page, {}, { capabilities: ["ATTENDANCE_MANAGE"] }, "staff");
  await expect(entry(page)).toBeVisible();
  expect(calls.status).toBe(1);
});

test("강사에게는 입구가 없다", async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${today}T01:30:00Z`));
  const calls = await installOpsAssistant(page);
  await page.goto("/dashboard");
  await loginAs(page, "Young 강사");
  await expect(page.getByRole("button", { name: "알림", exact: true })).toBeVisible();
  await expect(entry(page)).toHaveCount(0);
  expect(calls.status).toBe(0);
});
