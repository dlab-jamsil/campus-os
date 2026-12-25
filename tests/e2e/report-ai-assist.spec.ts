import { mkdir } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installAiAssist, reportDraftText, type AiAssistMockOptions } from "./support/ai-assist-mock";
import { demoTemplates, installReportBlockMock } from "./support/report-block-fixture";

type Phase = "학기 초" | "학기 중" | "학기 마무리";
const heights: Record<number, number> = { 1280: 720, 768: 1024, 390: 844 };
const shotDir = process.env.REPORT_ASSIST_SHOT_DIR;
const reportAssist = { purposes: ["FEEDBACK_DRAFT", "REPORT_DRAFT"], noticeAcknowledged: true };
const frame = (page: Page, label: string) => page.locator("section[data-block-index]").filter({ has: page.getByRole("heading", { name: label, exact: true }) });
const entry = (page: Page, label: string) => page.getByRole("button", { name: `${label} 초안 받기`, exact: true });
const panel = (page: Page, label: string) => page.getByRole("region", { name: `${label} 초안 받기` });

async function open(page: Page, phase: Phase, options: AiAssistMockOptions = {}, account = "관리자") {
  const report = await installReportBlockMock(page);
  const calls = await installAiAssist(page, { ...options, status: { ...reportAssist, ...options.status } });
  await page.goto("/feedback"); await loginAs(page, account);
  await page.getByRole("tab", { name: "포털 리포트", exact: true }).click();
  await page.getByRole("group", { name: "리포트 유형" }).getByRole("button", { name: phase, exact: true }).click();
  await page.getByRole("button", { name: "양식으로 작성 시작", exact: true }).click();
  await expect(page.getByRole("button", { name: "리포트 저장", exact: true })).toBeDisabled();
  return { report, calls };
}
async function generate(page: Page, label: string) {
  await entry(page, label).click();
  await panel(page, label).getByRole("button", { name: /초안 (다시 )?만들기/ }).click();
}

for (const width of [1280, 768, 390]) {
  test(`${width}px 관리자가 첫 사용 안내 뒤 총평 초안을 받아 덮어쓰기를 확인하고 저장한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: heights[width] });
    const { report, calls } = await open(page, "학기 마무리", { status: { noticeAcknowledged: false } });
    // 서술형 블록에만 버튼이 있다. 점수·성과·출결처럼 숫자·참조로 채우는 블록에는 없다.
    await expect(page.getByRole("button", { name: /초안 받기$/ })).toHaveCount(1);
    for (const label of ["목표 점수", "이번 학기 성과", "작품 수", "학기 출결"]) await expect(entry(page, label)).toHaveCount(0);
    const summary = page.getByRole("textbox", { name: "총평 내용", exact: true });
    await summary.fill("내가 먼저 쓴 총평");

    await entry(page, "총평").click();
    const notice = page.getByRole("dialog", { name: "작성 도우미를 쓰기 전에 확인해 주세요" });
    await expect(notice).toContainText("수업 기록 본문, 상담 기록, 검토자 메모는 보내지 않아요");
    await notice.getByRole("button", { name: "확인했어요" }).click();
    expect(calls.acknowledgements).toEqual([{ noticeVersion: 1 }]);
    const assist = panel(page, "총평");
    await expect(assist.getByRole("heading", { name: "총평 초안 받기" })).toBeFocused();
    await expect(assist.getByText("오늘 남은 횟수 27회")).toBeVisible();
    for (const name of ["수업 기록 진도", "학생 메모", "출결", "학습 목표 진도"]) await expect(assist.getByRole("checkbox", { name: new RegExp(`^${name}`) })).toBeChecked();
    await expect(assist.getByRole("checkbox", { name: /^진단 결과/ })).not.toBeChecked();
    const outbound = assist.getByRole("region", { name: "외부로 보내는 내용" });
    await expect(outbound).toContainText("이름과 연락처는 가려서 보내고");
    await assist.getByRole("textbox", { name: "선생님 메모" }).fill("마지막 두 주 동안 스스로 디버깅했다.");
    await expect(outbound).toContainText("선생님 메모를 국외 AI 서비스로 보내요");
    await assist.getByRole("button", { name: "초안 만들기" }).click();

    const result = assist.getByRole("region", { name: "받은 초안" });
    await expect(result.getByRole("heading", { name: "받은 초안" })).toBeFocused();
    await expect(result.getByRole("textbox", { name: "총평 초안" })).toHaveValue(reportDraftText.TEXT);
    await expect(result).toContainText("사용한 자료: 수업 기록 진도, 학생 메모, 출결, 학습 목표 진도, 선생님 메모");
    await expect(result).toContainText("메모에 있던 이름이나 연락처는 가린 뒤 보냈어요.");
    await expect(result).toContainText(`${reportDraftText.TEXT.length} / 1,000자`);
    await expect(result).toContainText("AI가 고른 자료로 쓴 초안이에요. 사실과 숫자를 확인한 뒤 넣고, 보호자에게 공개하기 전에 직접 확인해 주세요.");
    // 초안을 받으면 자료 선택은 접히고, 결과 바로 아래에 지금 쓴 내용이 보인다.
    await expect(assist.getByRole("group", { name: "보낼 자료" })).toHaveCount(0);
    await expect(assist.getByRole("button", { name: "자료 바꾸기" })).toHaveAttribute("aria-expanded", "false");
    const resultBox = (await result.boundingBox())!, inputBox = (await summary.boundingBox())!;
    expect(inputBox.y - (resultBox.y + resultBox.height)).toBeLessThanOrEqual(120);
    expect(inputBox.y - (resultBox.y + resultBox.height)).toBeGreaterThan(0);
    await expect(assist.getByText("오늘 남은 횟수 26회")).toBeVisible();
    expect(calls.reportDrafts).toHaveLength(1);
    expect(calls.reportDrafts[0]).toMatchObject({ enrollmentId: 51, semesterId: 101, phase: "ENDING", from: null, through: null, sources: ["CLASS_LOG", "STUDENT_NOTE", "ATTENDANCE", "GOAL_PROGRESS"], teacherNote: "마지막 두 주 동안 스스로 디버깅했다.", blockKeys: ["summary"] });
    expect(String(calls.reportDrafts[0].requestKey)).toMatch(/^assist-/);

    // 패널은 블록 제목 바로 아래 한 줄 전체를 쓰고, 입구 버튼은 제목과 같은 줄에 있다(390은 줄바꿈 허용).
    const block = (await frame(page, "총평").boundingBox())!, box = (await assist.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(block.x); expect(box.x + box.width).toBeLessThanOrEqual(block.x + block.width + 0.5);
    if (width >= 768) {
      const heading = (await frame(page, "총평").getByRole("heading", { name: "총평", exact: true }).boundingBox())!, button = (await entry(page, "총평").boundingBox())!;
      expect(Math.abs((heading.y + heading.height / 2) - (button.y + button.height / 2))).toBeLessThanOrEqual(6);
      expect(button.x + button.width).toBeLessThanOrEqual(block.x + block.width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    for (const button of await result.getByRole("button").all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(width >= 901 ? 40 : 44);
    if (shotDir) {
      await mkdir(shotDir, { recursive: true });
      // 고정 위치의 하단 버튼 줄과 화면 밖 바로가기 링크가 긴 블록 캡처에 겹치지 않게 한다.
      await page.addStyleTag({ content: "[data-report-footer] { position: static !important; } [data-skip-link] { display: none !important; }" });
      await frame(page, "총평").screenshot({ path: `${shotDir}/227-report-assist-${width}.png` });
    }

    // 이미 쓴 내용이 있으면 바꾸기 전에 확인한다. 기본 초점은 취소다.
    await result.getByRole("button", { name: "총평 초안으로 바꾸기" }).click();
    const confirm = page.getByRole("dialog", { name: "총평 내용을 초안으로 바꿀까요?" });
    await expect(confirm).toContainText("지금 쓴 내용이 받은 초안으로 바뀌어요.");
    await expect(confirm.getByRole("button", { name: "취소" })).toBeFocused();
    await confirm.getByRole("button", { name: "취소" }).click();
    await expect(summary).toHaveValue("내가 먼저 쓴 총평");
    await result.getByRole("button", { name: "총평 초안으로 바꾸기" }).click();
    await page.getByRole("dialog", { name: "총평 내용을 초안으로 바꿀까요?" }).getByRole("button", { name: "바꾸기" }).click();
    await expect(summary).toHaveValue(reportDraftText.TEXT);
    await expect(assist).toBeHidden();
    await expect(page.getByText("총평에 AI 초안을 넣었어요. 보호자에게 공개하기 전에 직접 확인해 주세요.")).toBeFocused();
    await expect.poll(() => calls.outcomes).toEqual([{ id: "9121", body: { outcome: "INSERTED" } }]);

    // 넣은 초안은 기존 저장 흐름으로만 서버에 간다.
    await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "리포트를 저장했어요" })).toBeVisible();
    const put = report.calls.find(call => call.path.endsWith("/phases/ENDING/content"));
    expect((put?.body?.blocks as { value: { text?: string } }[])[0].value.text).toBe(reportDraftText.TEXT);
  });
}

test("강사는 잘한 점·보완할 점 초안을 항목으로 덧붙이고 숫자 경고를 확인한다", async ({ page }) => {
  const text = "지난 4주 동안 반복문 과제 3개를 스스로 완성했어요.";
  const { report, calls } = await open(page, "학기 중", { reportResponses: [{ status: 200, warnings: ["NUMBER_NOT_IN_SOURCE"], text }, { status: 200 }] }, "Young 강사");
  await expect(page.getByRole("button", { name: /초안 받기$/ })).toHaveCount(2);
  for (const label of ["목표별 도달", "학습 지표"]) await expect(entry(page, label)).toHaveCount(0);

  await generate(page, "잘한 점");
  const strengths = panel(page, "잘한 점");
  await expect(strengths).toContainText("잘한 점 항목 하나로 넣어요.");
  const warning = strengths.locator("[data-warning='number']");
  await expect(warning).toHaveText("확인 필요 · 초안에 나온 숫자: 4, 3. 이 중 보낸 자료에 없는 숫자가 있어요. 맞는지 확인해 주세요.");
  await expect(strengths.getByRole("textbox", { name: "잘한 점 초안" })).toHaveAccessibleDescription(/초안에 나온 숫자: 4, 3/);
  if (shotDir) { await mkdir(shotDir, { recursive: true }); await page.addStyleTag({ content: "[data-report-footer] { position: static !important; } [data-skip-link] { display: none !important; }" }); await frame(page, "잘한 점").screenshot({ path: `${shotDir}/227-report-assist-warning-1280.png` }); }
  await strengths.getByRole("button", { name: "잘한 점 아래에 초안 덧붙이기" }).click();
  await expect(page.getByLabel("잘한 점 1번 내용")).toHaveValue(text);
  await expect(page.getByText("잘한 점에 AI 초안을 넣었어요. 숫자가 보낸 자료와 맞는지 확인해 주세요. 보호자에게 공개하기 전에 직접 확인해 주세요.")).toBeVisible();

  await generate(page, "보완할 점");
  const improvements = panel(page, "보완할 점");
  await expect(improvements).toContainText("지도 방법 초안이에요. 넣은 뒤 보완할 점을 직접 적어 주세요.");
  // 비어 있는 블록은 확인 없이 바꾼다.
  await improvements.getByRole("button", { name: "보완할 점 초안으로 바꾸기" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByLabel("보완할 점 1번 지도 방법")).toHaveValue(reportDraftText.IMPROVEMENT);
  await expect(page.getByLabel("보완할 점 1번 보완할 점")).toHaveValue("");
  await expect(page.getByText("보완할 점에 AI 초안을 넣었어요. 보완할 점은 직접 적어 주세요. 보호자에게 공개하기 전에 직접 확인해 주세요.")).toBeVisible();
  expect(calls.reportDrafts.map(body => body.blockKeys)).toEqual([["strengths"], ["improvements"]]);
  expect(calls.reportDrafts.map(body => body.phase)).toEqual(["MIDDLE", "MIDDLE"]);

  // 되돌리기는 초안을 넣기 전 값으로 돌린다.
  await frame(page, "보완할 점").getByRole("button", { name: "되돌리기" }).click();
  await expect(page.getByLabel("보완할 점 1번 지도 방법")).toHaveCount(0);
  await expect(page.getByText("되돌렸어요. 초안을 넣기 전 내용이에요.")).toBeFocused();
  expect(report.calls.filter(call => call.method === "PUT")).toHaveLength(0);
});

test("검증에 걸린 초안은 넣지 않고 입력을 지키며, 버린 것으로 기록한다", async ({ page }) => {
  const { calls } = await open(page, "학기 마무리", { reportResponses: [{ status: 422, code: "AI_ASSIST_OUTPUT_REJECTED" }, { status: 200, omitted: ["summary"] }, { status: 422, code: "AI_ASSIST_SOURCE_EMPTY" }, { status: 200 }] });
  await entry(page, "총평").click();
  const assist = panel(page, "총평");
  await assist.getByRole("textbox", { name: "선생님 메모" }).fill("발표를 끝까지 해냈다.");
  await assist.getByRole("button", { name: "초안 만들기" }).click();
  const alert = assist.getByRole("alert");
  await expect(alert).toHaveText("초안을 만들지 못했어요. 자료나 메모를 바꿔 다시 시도하거나 직접 작성해 주세요. 작성한 내용은 그대로 있어요.");
  await expect(alert).toBeFocused();
  await expect(assist.getByRole("textbox", { name: "선생님 메모" })).toHaveValue("발표를 끝까지 해냈다.");

  await assist.getByRole("button", { name: "초안 다시 만들기" }).click();
  await expect(alert).toHaveText("이 블록 초안은 넣을 수 없어요(보호자에게 보낼 수 없는 표현이 있었어요). 자료나 메모를 바꿔 다시 만들거나 직접 써 주세요.");
  await expect.poll(() => calls.outcomes).toEqual([{ id: "9121", body: { outcome: "DISCARDED" } }]);

  await assist.getByRole("button", { name: "초안 다시 만들기" }).click();
  await expect(alert).toContainText("고른 자료가 이 기간에 없어요.");
  // 자료와 메모를 모두 비우면 보내기 전에 막는다.
  for (const name of ["수업 기록 진도", "학생 메모", "출결", "학습 목표 진도"]) await assist.getByRole("checkbox", { name: new RegExp(`^${name}`) }).uncheck();
  await assist.getByRole("textbox", { name: "선생님 메모" }).fill("");
  await expect(assist.getByRole("button", { name: "초안 다시 만들기" })).toBeDisabled();
  await expect(assist.getByRole("button", { name: "초안 다시 만들기" })).toHaveAccessibleDescription("보낼 자료를 하나 이상 고르거나 선생님 메모를 적어 주세요.");
  await assist.getByRole("checkbox", { name: /^진단 결과/ }).check();
  await assist.getByRole("button", { name: "초안 다시 만들기" }).click();
  await expect(assist.getByRole("region", { name: "받은 초안" })).toBeVisible();
  expect(calls.reportDrafts.at(-1)).toMatchObject({ sources: ["ASSESSMENT"], teacherNote: null });
  // Esc로 닫아도 받은 초안은 버린 것으로 기록한다.
  await assist.getByRole("textbox", { name: "총평 초안" }).press("Escape");
  await expect(assist).toHaveCount(0);
  await expect(entry(page, "총평")).toBeFocused();
  await expect.poll(() => calls.outcomes.at(-1)).toEqual({ id: "9122", body: { outcome: "DISCARDED" } });
  expect(calls.reportDrafts).toHaveLength(4);
});

test("캠퍼스에서 기능을 꺼 두면 초안 받기 버튼을 그리지 않는다", async ({ page }) => {
  await open(page, "학기 마무리", { status: { enabled: false, providerReady: false, purposes: [] } });
  await expect(page.getByRole("textbox", { name: "총평 내용", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /초안 받기$/ })).toHaveCount(0);
});

test("요청 중 기능이 꺼지면 모든 블록의 초안 받기를 막고 직접 작성하도록 안내한다", async ({ page }) => {
  const { calls } = await open(page, "학기 중", { reportResponses: [{ status: 503, code: "AI_ASSIST_DISABLED" }] });
  await generate(page, "잘한 점");
  const assist = panel(page, "잘한 점");
  const message = "지금은 작성 도우미를 사용할 수 없어요. 직접 작성해 주세요. 작성한 내용은 그대로 있어요.";
  await expect(assist.getByRole("alert")).toHaveText(message);
  await expect(assist.getByRole("button", { name: "초안 다시 만들기" })).toBeDisabled();
  await assist.getByRole("button", { name: "잘한 점 초안 받기 닫기" }).click();
  // 닫았다 열어도 다시 요청하지 않고, 다른 블록도 같은 이유로 막힌다.
  for (const label of ["잘한 점", "보완할 점"]) {
    await expect(entry(page, label)).toHaveAttribute("aria-disabled", "true");
    await expect(entry(page, label)).toHaveAccessibleDescription(message);
    await entry(page, label).click({ force: true });
    await expect(panel(page, label)).toHaveCount(0);
  }
  expect(calls.reportDrafts).toHaveLength(1);
});

test("권한이 없다는 응답을 받으면 작성기의 모든 초안 받기 버튼을 숨긴다", async ({ page }) => {
  const { calls } = await open(page, "학기 중", { reportResponses: [{ status: 403, code: "AI_ASSIST_FORBIDDEN" }] }, "Young 강사");
  await expect(page.getByRole("button", { name: /초안 받기$/ })).toHaveCount(2);
  await generate(page, "보완할 점");
  await expect(page.getByRole("button", { name: /초안 받기$/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "보완할 점 추가" })).toBeEnabled();
  expect(calls.reportDrafts).toHaveLength(1);
});

test("되돌리기는 내용만 넣기 전으로 돌리고 보호자 숨김 설정은 유지하며, 저장한 뒤에는 사라진다", async ({ page }) => {
  const summarySection = demoTemplates.ENDING.sections[0];
  summarySection.required = false;
  try {
    const { report } = await open(page, "학기 마무리");
    const summary = page.getByRole("textbox", { name: "총평 내용", exact: true });
    await summary.fill("내가 먼저 쓴 총평");
    await generate(page, "총평");
    await panel(page, "총평").getByRole("button", { name: "총평 초안으로 바꾸기" }).click();
    await page.getByRole("dialog", { name: "총평 내용을 초안으로 바꿀까요?" }).getByRole("button", { name: "바꾸기" }).click();
    await expect(summary).toHaveValue(reportDraftText.TEXT);
    const hide = frame(page, "총평").getByLabel("이 리포트에서는 보호자에게 숨기기");
    await hide.check();
    await frame(page, "총평").getByRole("button", { name: "되돌리기" }).click();
    await expect(summary).toHaveValue("내가 먼저 쓴 총평");
    await expect(hide).toBeChecked();
    await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "리포트를 저장했어요" })).toBeVisible();
    const put = report.calls.filter(call => call.method === "PUT").at(-1);
    expect((put?.body?.blocks as { hidden: boolean; value: { text?: string } }[])[0]).toMatchObject({ hidden: true, value: { text: "내가 먼저 쓴 총평" } });

    // 저장한 뒤에는 이전 되돌리기 상태가 남지 않는다.
    await generate(page, "총평");
    await panel(page, "총평").getByRole("button", { name: "총평 아래에 초안 덧붙이기" }).click();
    await expect(frame(page, "총평").getByRole("button", { name: "되돌리기" })).toBeVisible();
    await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "리포트를 저장했어요" })).toBeVisible();
    await expect(frame(page, "총평").getByRole("button", { name: "되돌리기" })).toHaveCount(0);
  } finally {
    summarySection.required = true;
  }
});

test("저장이 거절되면 되돌리기 기록을 남겨 초안을 넣기 전 원문으로 돌아가고 보호자 숨김 설정은 유지한다", async ({ page }) => {
  const summarySection = demoTemplates.ENDING.sections[0];
  summarySection.required = false;
  try {
    const { report } = await open(page, "학기 마무리", { reportResponses: [{ status: 200, text: "보호자에게 보낼 수 없는 금지어가 들어간 초안이에요." }] });
    const summary = page.getByRole("textbox", { name: "총평 내용", exact: true });
    await summary.fill("내가 먼저 쓴 총평");
    await generate(page, "총평");
    await panel(page, "총평").getByRole("button", { name: "총평 초안으로 바꾸기" }).click();
    await page.getByRole("dialog", { name: "총평 내용을 초안으로 바꿀까요?" }).getByRole("button", { name: "바꾸기" }).click();
    const hide = frame(page, "총평").getByLabel("이 리포트에서는 보호자에게 숨기기");
    await hide.check();
    await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
    await expect(frame(page, "총평")).toContainText("보호자에게 보낼 수 없는 표현이 있어요.");
    expect(report.calls.filter(call => call.method === "PUT")).toHaveLength(1);
    const undo = frame(page, "총평").getByRole("button", { name: "되돌리기" });
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(summary).toHaveValue("내가 먼저 쓴 총평");
    await expect(hide).toBeChecked();
    await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "리포트를 저장했어요" })).toBeVisible();
    expect((report.calls.filter(call => call.method === "PUT").at(-1)?.body?.blocks as { hidden: boolean; value: { text?: string } }[])[0]).toMatchObject({ hidden: true, value: { text: "내가 먼저 쓴 총평" } });
  } finally {
    summarySection.required = true;
  }
});

test("관련 목표만 고른 항목도 바꾸기 전에 확인하고, 취소하면 선택을 지킨다", async ({ page }) => {
  await open(page, "학기 중");
  await page.getByRole("button", { name: "잘한 점 추가" }).click();
  await page.getByLabel("잘한 점 1번 관련 목표").selectOption("loop");
  await generate(page, "잘한 점");
  await panel(page, "잘한 점").getByRole("button", { name: "잘한 점 초안으로 바꾸기" }).click();
  const confirm = page.getByRole("dialog", { name: "잘한 점 내용을 초안으로 바꿀까요?" });
  await expect(confirm).toContainText("지금 적은 항목 1개가 받은 초안으로 바뀌어요.");
  await confirm.getByRole("button", { name: "취소" }).click();
  await expect(page.getByLabel("잘한 점 1번 관련 목표")).toHaveValue("loop");
  await expect(page.getByLabel("잘한 점 1번 내용")).toHaveValue("");
});

test("가림 표시가 남은 초안을 넣으면 블록에 경고를 두고, 저장은 확인을 받으며 고치기 전에는 공개하지 않는다", async ({ page }) => {
  const masked = "[다른 학생]과 함께 반복문 과제를 끝까지 완성했어요.";
  const { report } = await open(page, "학기 마무리", { reportResponses: [{ status: 200, warnings: ["MASK_TOKEN_REMAINING"], text: masked }] });
  await generate(page, "총평");
  const assist = panel(page, "총평");
  await expect(assist).toContainText("확인 필요 · [다른 학생] 같은 가림 표시가 남아 있어요.");
  await assist.getByRole("button", { name: "총평 초안으로 바꾸기" }).click();
  const warning = frame(page, "총평").locator("[data-masked-warning]");
  await expect(warning).toHaveText("[다른 학생] 같은 가림 표시가 남아 있어요. 그대로 저장할 수는 있지만, 실제 표현으로 고치기 전에는 공개할 수 없어요.");

  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  const confirm = page.getByRole("dialog", { name: "가림 표시가 남아 있어요" });
  await expect(confirm).toContainText("총평에 [다른 학생] 같은 가림 표시가 있어요.");
  await expect(confirm.getByRole("button", { name: "고치기" })).toBeFocused();
  await confirm.getByRole("button", { name: "고치기" }).click();
  expect(report.calls.filter(call => call.method === "PUT")).toHaveLength(0);
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await page.getByRole("dialog", { name: "가림 표시가 남아 있어요" }).getByRole("button", { name: "그대로 저장" }).click();
  await expect(page.getByRole("status").filter({ hasText: "리포트를 저장했어요" })).toBeVisible();
  await expect(page.getByRole("button", { name: "포털에 공개", exact: true })).toBeDisabled();
  await expect(page.locator("#report-footer-note")).toHaveText("총평에 [다른 학생] 같은 가림 표시가 남아 있어요. 고쳐서 저장한 뒤 공개할 수 있어요.");

  await page.getByRole("textbox", { name: "총평 내용", exact: true }).fill("친구와 함께 반복문 과제를 끝까지 완성했어요.");
  await expect(warning).toHaveCount(0);
});

test("오늘 횟수를 다 쓰면 버튼을 막고 이유를 보여 준다", async ({ page }) => {
  await open(page, "학기 마무리", { status: { enabled: false, remainingToday: 0 } });
  const blocked = entry(page, "총평");
  await expect(blocked).toHaveAttribute("aria-disabled", "true");
  await expect(blocked).toHaveAccessibleDescription("오늘 쓸 수 있는 횟수를 모두 썼어요. 직접 작성해 주세요.");
  await blocked.click({ force: true });
  await expect(panel(page, "총평")).toHaveCount(0);
});

test("요청 중 하루 한도에 걸리면 남은 시간을 안내하고 남은 횟수를 0으로 바꾼다", async ({ page: other }) => {
  const { calls } = await open(other, "학기 마무리", { status: { remainingToday: 2 }, reportResponses: [{ status: 429, code: "AI_ASSIST_DAILY_LIMIT", retryAfter: 7200 }] });
  await entry(other, "총평").click();
  const assist = panel(other, "총평");
  await expect(assist.getByText("오늘 남은 횟수 2회")).toHaveAttribute("data-low", "true");
  await assist.getByRole("button", { name: "초안 만들기" }).click();
  await expect(assist.getByRole("alert")).toHaveText("오늘 쓸 수 있는 횟수를 모두 썼어요. 약 2시간 뒤에 다시 쓸 수 있어요. 직접 작성해 주세요.");
  await expect(assist.getByText("오늘 남은 횟수 0회")).toBeVisible();
  await expect(assist.getByRole("button", { name: "초안 다시 만들기" })).toBeDisabled();
  expect(calls.reportDrafts).toHaveLength(1);
});

test("저장 충돌 중에는 초안을 받을 수 없고, 넣은 초안도 기존 버전 충돌 흐름을 그대로 거친다", async ({ page }) => {
  const { report } = await open(page, "학기 마무리");
  await generate(page, "총평");
  await panel(page, "총평").getByRole("button", { name: "총평 초안으로 바꾸기" }).click();
  const summary = page.getByRole("textbox", { name: "총평 내용", exact: true });
  await expect(summary).toHaveValue(reportDraftText.TEXT);

  const saved = report.state.reports.ENDING as { version: number; document: { blocks: { value: Record<string, unknown> }[] } };
  saved.version += 1; saved.document.blocks[0].value = { text: "다른 선생님이 저장한 총평" };
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  const compare = page.getByRole("region", { name: "최신 작성본과 비교" });
  await expect(compare).toContainText(reportDraftText.TEXT);
  await expect(compare).toContainText("다른 선생님이 저장한 총평");
  await expect(entry(page, "총평")).toHaveAttribute("aria-disabled", "true");
  // 비교 중에는 되돌리기만 막고, 최신본 기준으로 계속 작성하기로 정하면 거둔다.
  await expect(page.getByRole("button", { name: "되돌리기" })).toBeDisabled();
  await entry(page, "총평").click({ force: true });
  await expect(panel(page, "총평")).toHaveCount(0);
  await page.getByRole("button", { name: "내 입력으로 계속 작성" }).click();
  await expect(entry(page, "총평")).not.toHaveAttribute("aria-disabled", "true");
  await expect(page.getByRole("button", { name: "되돌리기" })).toHaveCount(0);
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "리포트를 저장했어요" })).toBeVisible();
  const last = report.calls.filter(call => call.method === "PUT").at(-1);
  expect(last?.body?.version).toBe(1);
  expect((last?.body?.blocks as { value: { text?: string } }[])[0].value.text).toBe(reportDraftText.TEXT);
});
