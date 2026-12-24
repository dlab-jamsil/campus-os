import type { Page } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installAiAssist, type AiAssistMockOptions } from "./support/ai-assist-mock";
import { installMessages } from "./support/messaging-follow-up-fixture";

const KEY_POINTS = "12월 31일 수업은 휴강, 보강은 1월 3일 토요일 10시";
const shotDir = process.env.AI_ASSIST_SHOT_DIR;

async function open(page: Page, options: AiAssistMockOptions = {}, extraRoutes?: () => Promise<void>) {
  const mutations = await installMessages(page);
  const calls = await installAiAssist(page, options);
  await extraRoutes?.();
  await page.goto("/messages");
  await loginAs(page, "관리자");
  await expect(page.getByRole("textbox", { name: "발송 내용" })).toBeVisible();
  return { mutations, calls };
}

const body = (page: Page) => page.getByRole("textbox", { name: "발송 내용" });
const entry = (page: Page) => page.getByRole("button", { name: "작성 도우미", exact: true });
const panel = (page: Page) => page.getByRole("region", { name: "작성 도우미" });

async function acknowledgeAndOpen(page: Page, shot?: string) {
  await entry(page).click();
  const notice = page.getByRole("dialog", { name: "작성 도우미를 쓰기 전에 확인해 주세요" });
  await expect(notice).toBeVisible();
  await expect(notice.getByRole("button", { name: "확인했어요" })).toBeFocused();
  if (shot) await page.screenshot({ path: shot });
  await notice.getByRole("button", { name: "확인했어요" }).click();
  await expect(notice).toBeHidden();
  await expect(panel(page)).toBeVisible();
  // 안내를 확인하면 열린 패널 제목으로 초점이 간다.
  await expect(panel(page).getByRole("heading", { name: "작성 도우미" })).toBeFocused();
}

for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1280, height: 720 }]) {
  test(`${viewport.width}px 첫 사용 안내를 확인하고 고친 초안을 본문에 넣은 뒤 되돌린다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const { mutations, calls } = await open(page);
    await body(page).fill("기존 안내");

    // 글자 수 옆의 byte·단문/장문 판정과 도우미 버튼이 같은 줄에 놓인다(390은 줄바꿈 허용).
    await expect(page.getByText("5 / 2,000자 · 9byte · 단문(SMS)")).toBeVisible();
    if (viewport.width >= 768) {
      const count = (await page.getByText(/2,000자 · .*byte/).boundingBox())!;
      const button = (await entry(page).boundingBox())!;
      expect(Math.abs((count.y + count.height / 2) - (button.y + button.height / 2))).toBeLessThanOrEqual(4);
    }

    await acknowledgeAndOpen(page, shotDir && `${shotDir}/217-notice-${viewport.width}.png`);
    expect(calls.acknowledgements).toEqual([{ noticeVersion: 1 }]);

    await expect(panel(page).getByText("오늘 남은 횟수 27회")).toBeVisible();
    await expect(panel(page).getByRole("button", { name: "초안 만들기" })).toBeDisabled();
    await expect(panel(page).getByRole("button", { name: "초안 만들기" })).toHaveAccessibleDescription("꼭 들어갈 내용을 입력해 주세요.");
    await panel(page).getByLabel("안내 종류").selectOption("CLASS_CANCELLATION");
    await panel(page).getByRole("textbox", { name: "꼭 들어갈 내용" }).fill(KEY_POINTS);
    await panel(page).getByRole("button", { name: "초안 만들기" }).click();

    const drafts = panel(page).getByRole("region", { name: "초안 2개" });
    await expect(drafts).toBeVisible();
    await expect(panel(page).getByText("오늘 남은 횟수 26회")).toBeVisible();
    await expect(drafts.getByText(/입력에 없던 숫자가 있어요/)).toBeVisible();
    await expect(drafts.getByText("입력에 있던 이름이나 연락처는 가린 뒤 보냈어요.")).toBeVisible();
    // 초안만으로는 본문이 바뀌지 않는다.
    await expect(body(page)).toHaveValue("기존 안내");
    const request = calls.drafts[0];
    expect(Object.keys(request).sort()).toEqual(["allowedVariables", "existingText", "keyPoints", "length", "mode", "purposeHint", "requestKey", "templateId", "tone"]);
    expect(request).toMatchObject({ mode: "DRAFT", purposeHint: "CLASS_CANCELLATION", keyPoints: KEY_POINTS, existingText: null, templateId: null, length: "LMS", tone: "POLITE", allowedVariables: ["student", "guardian"] });
    expect(String(request.requestKey)).toMatch(/^assist-\d+-[\w-]+$/);
    await expect(drafts.getByRole("heading", { name: "초안 2개" })).toBeFocused();
    if (shotDir) {
      await entry(page).evaluate(element => element.scrollIntoView({ block: "start" }));
      await page.screenshot({ path: `${shotDir}/217-drafts-${viewport.width}.png` });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);

    const first = drafts.getByRole("textbox", { name: "초안 1" });
    await first.fill("{{guardian}}님, 12월 31일은 휴강이고 1월 3일 10시에 보강합니다.");
    await expect(drafts.getByText("초안 1 (고침)")).toBeVisible();
    await drafts.getByRole("button", { name: "초안 1 본문에 넣기" }).click();
    await expect(body(page)).toHaveValue("{{guardian}}님, 12월 31일은 휴강이고 1월 3일 10시에 보강합니다.");
    await expect.poll(() => calls.outcomes).toEqual([{ id: "9121", body: { outcome: "INSERTED" } }]);
    // 넣으면 패널을 접어 바뀐 본문과 되돌리기를 한 화면에 둔다.
    await expect(panel(page)).toHaveCount(0);
    const inserted = page.getByText("본문에 초안을 넣었어요. 보내기 전에 내용을 확인해 주세요.");
    await expect(inserted).toBeFocused();
    await expect(inserted).toBeInViewport();
    await expect(body(page)).toBeInViewport();
    await page.getByRole("button", { name: "되돌리기" }).click();
    await expect(body(page)).toHaveValue("기존 안내");
    await expect(page.getByRole("button", { name: "되돌리기" })).toHaveCount(0);
    // 사라진 되돌리기 대신 결과 안내로 초점을 옮긴다.
    await expect(page.getByText("되돌렸어요. 초안을 넣기 전 본문 내용이에요.")).toBeFocused();
    // 도우미는 저장·발송 API를 부르지 않는다.
    expect(mutations).toHaveLength(0);

    // 확인한 계정에는 안내가 다시 나오지 않는다.
    await entry(page).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(panel(page)).toBeVisible();
    // 키보드로 닫으면 초점이 패널을 연 버튼으로 돌아간다.
    await panel(page).getByRole("button", { name: "작성 도우미 닫기" }).press("Enter");
    await expect(panel(page)).toHaveCount(0);
    await expect(entry(page)).toHaveAttribute("aria-expanded", "false");
    await expect(entry(page)).toBeFocused();
    await entry(page).click();
    await expect(panel(page)).toBeVisible();
  });
}

test("다듬기·줄이기는 본문을 보내고 넣지 않은 초안은 버린 것으로 기록한다", async ({ page }) => {
  const { calls } = await open(page, { status: { noticeAcknowledged: true } });
  await entry(page).click();
  const modes = panel(page).getByRole("group", { name: "작성 도우미 작업" });
  await modes.getByRole("button", { name: "줄이기" }).click();
  await expect(panel(page).getByRole("button", { name: "초안 만들기" })).toHaveAccessibleDescription("본문을 먼저 써 주세요. 쓴 내용을 줄여 드려요.");
  await body(page).fill("{{student}} 학생 안내 {{date}}");
  await expect(panel(page).getByRole("button", { name: "초안 만들기" })).toHaveAccessibleDescription("학생 이름·보호자 이름 말고 다른 변수가 있으면 다듬을 수 없어요.");
  await body(page).fill("{{guardian}}님, 이번 주 수요일 수업은 학교 행사로 쉬고 다음 주 토요일 오전 10시에 보강 수업을 진행합니다.");
  await panel(page).getByLabel("길이").selectOption("SMS");
  await panel(page).getByRole("button", { name: "초안 만들기" }).click();
  await expect(panel(page).getByRole("region", { name: "초안 1개" })).toBeVisible();
  expect(calls.drafts[0]).toMatchObject({ mode: "SHORTEN", keyPoints: null, length: "SMS", existingText: expect.stringContaining("보강 수업") });
  await panel(page).getByRole("button", { name: "초안 버리기" }).click();
  await expect(panel(page).getByRole("region", { name: /초안 \d개/ })).toHaveCount(0);
  await expect(panel(page).getByRole("button", { name: "초안 만들기" })).toBeFocused();
  await expect.poll(() => calls.outcomes).toEqual([{ id: "9121", body: { outcome: "DISCARDED" } }]);
  await expect(body(page)).toHaveValue(/보강 수업을 진행합니다/);
});

test("실패하면 입력을 그대로 두고 상황에 맞는 다음 행동을 안내한다", async ({ page }) => {
  const { calls, mutations } = await open(page, {
    status: { noticeAcknowledged: true },
    draftResponses: [
      { status: 422, code: "AI_ASSIST_OUTPUT_REJECTED" },
      { status: 409, code: "AI_ASSIST_REQUEST_KEY_REUSED" },
      "abort",
      { status: 503, code: "AI_ASSIST_UNAVAILABLE" },
      { status: 429, code: "AI_ASSIST_RATE_LIMITED", retryAfter: 2 },
      { status: 503, code: "AI_ASSIST_DISABLED" },
    ],
  });
  const logs: string[] = [];
  page.on("console", message => logs.push(message.text()));
  page.on("pageerror", error => logs.push(error.message));
  await body(page).fill("작성 중인 본문");
  await entry(page).click();
  const points = panel(page).getByRole("textbox", { name: "꼭 들어갈 내용" });
  await points.fill(KEY_POINTS);
  const generate = panel(page).getByRole("button", { name: /초안 (다시 )?만들기/ });
  const alert = panel(page).getByRole("alert");
  await generate.click();
  await expect(alert).toHaveText(/초안을 만들지 못했어요. 내용을 조금 바꿔 다시 시도하거나 직접 작성해 주세요. 작성한 내용은 그대로 있어요./);
  await generate.click();
  await expect(alert).toHaveText(/같은 요청이 이미 처리됐어요. 다시 시도하면 새 요청으로 보내요./);
  await generate.click();
  await expect(alert).toHaveText(/연결하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요./);
  await generate.click();
  await expect(alert).toHaveText(/작성 도우미가 응답하지 않아요/);
  await generate.click();
  await expect(alert).toHaveText(/요청이 많아요. 2초 뒤에 다시 시도해 주세요./);
  await expect(generate).toBeDisabled();
  // 막힌 버튼 대신 실패 안내로 초점을 옮긴다.
  await expect(alert).toBeFocused();
  await expect(generate).toBeEnabled({ timeout: 5000 });
  await generate.click();
  await expect(alert).toHaveText(/지금은 작성 도우미를 사용할 수 없어요. 직접 작성해 주세요./);
  await expect(generate).toBeDisabled();
  await expect(alert).toBeFocused();
  // 시도마다 새 요청 키를 쓰고, 입력과 본문은 지우지 않는다.
  expect(new Set(calls.drafts.map(item => item.requestKey)).size).toBe(6);
  await expect(points).toHaveValue(KEY_POINTS);
  await expect(body(page)).toHaveValue("작성 중인 본문");
  expect(calls.outcomes).toEqual([]);
  expect(mutations).toHaveLength(0);
  // 입력과 본문은 콘솔·오류 정보에 남기지 않는다.
  expect(logs.filter(text => text.includes("12월 31일") || text.includes("작성 중인 본문"))).toEqual([]);
  await expect(page.getByRole("button", { name: "오류 정보 복사" })).toHaveCount(0);
});

test("안내를 확인하지 않은 요청은 안내 창으로 돌아가고 하루 한도는 이유를 보여 준다", async ({ page }) => {
  const { calls } = await open(page, { status: { noticeAcknowledged: true }, draftResponses: [{ status: 409, code: "AI_ASSIST_NOTICE_REQUIRED" }, { status: 429, code: "AI_ASSIST_DAILY_LIMIT", retryAfter: 7200 }] });
  await entry(page).click();
  await panel(page).getByRole("textbox", { name: "꼭 들어갈 내용" }).fill(KEY_POINTS);
  await panel(page).getByRole("button", { name: "초안 만들기" }).click();
  const notice = page.getByRole("dialog", { name: "작성 도우미를 쓰기 전에 확인해 주세요" });
  await notice.getByRole("button", { name: "확인했어요" }).click();
  await expect(calls.acknowledgements).toHaveLength(1);
  await panel(page).getByRole("textbox", { name: "꼭 들어갈 내용" }).fill(KEY_POINTS);
  await panel(page).getByRole("button", { name: "초안 만들기" }).click();
  await expect(panel(page).getByRole("alert")).toHaveText("오늘 쓸 수 있는 횟수를 모두 썼어요. 약 2시간 뒤에 다시 쓸 수 있어요. 직접 작성해 주세요.");
  await expect(panel(page).getByRole("alert")).toBeFocused();
  await expect(panel(page).getByText("오늘 남은 횟수 0회")).toBeVisible();
  await panel(page).getByRole("button", { name: "보내는 내용 안내" }).click();
  const review = page.getByRole("dialog", { name: "작성 도우미를 쓰기 전에 확인해 주세요" });
  await expect(review.getByRole("button", { name: "확인했어요" })).toHaveCount(0);
  await review.getByRole("button", { name: "닫기" }).first().click();
  await expect(review).toBeHidden();
  // 만들기 버튼이 막혀 있으면 패널 제목으로 초점을 돌린다.
  await expect(panel(page).getByRole("heading", { name: "작성 도우미" })).toBeFocused();
});

const unavailable: Array<[string, AiAssistMockOptions, string | null]> = [
  ["캠퍼스에서 끄면", { status: { enabled: false, purposes: ["MESSAGE_DRAFT"] } }, null],
  ["상태를 읽지 못하면", { statusFailure: 404 }, null],
  ["문자 용도를 허용하지 않으면", { status: { purposes: ["FEEDBACK_DRAFT"] } }, null],
  ["공급자가 준비되지 않으면", { status: { enabled: false, providerReady: false } }, "작성 도우미가 아직 준비되지 않았어요. 직접 작성해 주세요."],
  ["월 예산을 다 쓰면", { status: { enabled: false, campusBudgetState: "EXHAUSTED" } }, "이번 달 캠퍼스 사용 한도를 모두 썼어요. 직접 작성해 주세요."],
];
for (const [label, options, reason] of unavailable) {
  test(`${label} 작성 도우미를 ${reason ? "막고 이유를 보여 준다" : "숨기고"} 직접 작성은 그대로 둔다`, async ({ page }) => {
    await open(page, options);
    await body(page).fill("직접 쓴 안내");
    await expect(page.getByText("7 / 2,000자 · 12byte · 단문(SMS)")).toBeVisible();
    if (!reason) {
      await expect(entry(page)).toHaveCount(0);
      return;
    }
    // disabled 대신 aria-disabled라 키보드로 닿고 이유를 읽을 수 있으며, 눌러도 열리지 않는다.
    await expect(entry(page)).toHaveAttribute("aria-disabled", "true");
    await expect(entry(page)).toHaveAccessibleDescription(reason);
    expect(await entry(page).evaluate(element => getComputedStyle(element).opacity)).toBe("0.55");
    await entry(page).focus();
    await entry(page).press("Enter");
    await expect(panel(page)).toHaveCount(0);
    await expect(entry(page)).toBeFocused();
  });
}

test("알림톡 템플릿의 대체 문자는 템플릿 기준으로 만들고 대체 문자 칸에만 넣는다", async ({ page }) => {
  const { calls, mutations } = await open(page, { status: { noticeAcknowledged: true } });
  await page.getByRole("combobox", { name: "템플릿", exact: true }).selectOption("1202");
  const fallback = page.getByRole("textbox", { name: "대체 문자" });
  await expect(fallback).toHaveValue("#{학생이름} 학생 대체 안내");
  await page.getByRole("button", { name: "대체 문자 작성 도우미" }).click();
  const region = page.getByRole("region", { name: "대체 문자 작성 도우미" });
  await expect(region.getByText(/승인된 템플릿 본문은 바뀌지 않아요/)).toBeVisible();
  await region.getByRole("button", { name: "초안 만들기" }).click();
  await region.getByRole("button", { name: "초안 1 대체 문자에 넣기" }).click();
  await expect(fallback).toHaveValue("#{학생이름} 학생 수업 안내 문자입니다.");
  expect(calls.drafts[0]).toMatchObject({ mode: "ALIMTALK_FALLBACK", templateId: 1202, keyPoints: null, existingText: null, allowedVariables: [] });
  expect(mutations).toHaveLength(0);
});

test("마지막 남은 횟수로 받은 초안은 넣고 되돌릴 수 있지만 새로 만들 수는 없다", async ({ page }) => {
  const { calls } = await open(page, { status: { noticeAcknowledged: true, remainingToday: 1 } });
  await body(page).fill("기존 안내");
  await entry(page).click();
  await panel(page).getByRole("textbox", { name: "꼭 들어갈 내용" }).fill(KEY_POINTS);
  await panel(page).getByRole("button", { name: "초안 만들기" }).click();
  await expect(panel(page).getByText("오늘 남은 횟수 0회")).toBeVisible();
  const again = panel(page).getByRole("button", { name: "초안 다시 만들기" });
  await expect(again).toBeDisabled();
  await expect(again).toHaveAccessibleDescription("오늘 쓸 수 있는 횟수를 모두 썼어요. 직접 작성해 주세요.");
  await panel(page).getByRole("button", { name: "초안 2 본문에 넣기" }).click();
  await expect(body(page)).toHaveValue(/1월 3일\(토\) 10시에 보강합니다/);
  await expect(entry(page)).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByText("본문에 초안을 넣었어요. 보내기 전에 내용을 확인해 주세요.")).toBeFocused();
  await page.getByRole("button", { name: "되돌리기" }).click();
  await expect(body(page)).toHaveValue("기존 안내");
  await expect(page.getByText("되돌렸어요. 초안을 넣기 전 본문 내용이에요.")).toBeFocused();
  expect(calls.drafts).toHaveLength(1);
  await expect.poll(() => calls.outcomes).toEqual([{ id: "9121", body: { outcome: "INSERTED" } }]);
});

test("대체 문자 생성 중 템플릿을 바꾸면 늦게 온 이전 템플릿 초안을 버린다", async ({ page }) => {
  const { calls } = await open(page, { status: { noticeAcknowledged: true }, draftResponses: [{ status: 200, delayMs: 1500 }] }, async () => {
    await page.route("**/api/v1/messages/templates*", async route => {
      if (route.request().method() !== "GET") return route.fallback();
      const template = { id: 1202, code: "NOTICE", name: "수업 알림", content: "#{학생이름} 학생 수업 안내", channel: "ALIMTALK", fallbackContent: "#{학생이름} 학생 대체 안내", defaultChannelPolicy: "ALIMTALK_FIRST", purpose: "INFORMATIONAL", variables: ["학생이름"], alimtalkSendable: false, active: true, version: 1,
        providerBinding: { id: 2201, provider: "PPURIO", channel: "ALIMTALK", providerTemplateId: null, status: "UNLINKED", revision: 1, providerRevision: null, lastSyncedAt: null, failureCode: null, version: 0 } };
      return route.fulfill({ json: [template, { ...template, id: 1203, code: "NOTICE_B", name: "보강 알림", fallbackContent: "#{학생이름} 학생 보강 대체 안내" }] });
    });
  });
  const templates = page.getByRole("combobox", { name: "템플릿", exact: true });
  await templates.selectOption("1202");
  await page.getByRole("button", { name: "대체 문자 작성 도우미" }).click();
  await page.getByRole("region", { name: "대체 문자 작성 도우미" }).getByRole("button", { name: "초안 만들기" }).click();
  await expect.poll(() => calls.drafts.length).toBe(1);
  await templates.selectOption("1203");
  const fallback = page.getByRole("textbox", { name: "대체 문자" });
  await expect(fallback).toHaveValue("#{학생이름} 학생 보강 대체 안내");
  await page.waitForTimeout(2000);
  await expect(page.getByRole("region", { name: /초안 \d개/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /대체 문자에 넣기/ })).toHaveCount(0);
  await expect(fallback).toHaveValue("#{학생이름} 학생 보강 대체 안내");
  expect(calls.drafts[0]).toMatchObject({ templateId: 1202 });
  expect(calls.outcomes).toEqual([]);
});

test("남은 횟수 0에서 패널을 닫으면 막힌 입구 버튼에 초점이 남는다", async ({ page }) => {
  await open(page, { status: { noticeAcknowledged: true, remainingToday: 1 } });
  await entry(page).click();
  await panel(page).getByRole("textbox", { name: "꼭 들어갈 내용" }).fill(KEY_POINTS);
  await panel(page).getByRole("button", { name: "초안 만들기" }).click();
  await expect(panel(page).getByRole("heading", { name: "초안 2개" })).toBeFocused();
  await panel(page).getByRole("button", { name: "작성 도우미 닫기" }).press("Enter");
  await expect(panel(page)).toHaveCount(0);
  await expect(entry(page)).toBeFocused();
  await expect(entry(page)).toHaveAttribute("aria-disabled", "true");
  await expect(entry(page)).toHaveAccessibleDescription("오늘 쓸 수 있는 횟수를 모두 썼어요. 직접 작성해 주세요.");
  await entry(page).press("Enter");
  await expect(panel(page)).toHaveCount(0);
  await expect(entry(page)).toBeFocused();
});
