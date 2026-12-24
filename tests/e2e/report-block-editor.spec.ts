import { mkdir } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installReportBlockMock } from "./support/report-block-fixture";

const heights: Record<number, number> = { 1280: 720, 768: 1024, 390: 844 };
const phaseTab = (page: Page, name: "학기 초" | "중간" | "마무리") => page.getByRole("group", { name: "리포트 유형" }).getByRole("button", { name, exact: true });
const frame = (page: Page, label: string) => page.locator("section[data-block-index]").filter({ has: page.getByRole("heading", { name: label, exact: true }) });

async function openReport(page: Page, phase: "학기 초" | "중간" | "마무리") {
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "포털 리포트", exact: true }).click();
  await phaseTab(page, phase).click();
}
async function start(page: Page) {
  await page.getByRole("button", { name: "양식으로 작성 시작", exact: true }).click();
  await expect(page.getByRole("button", { name: "리포트 저장", exact: true })).toBeDisabled();
}
async function saveAndPublish(page: Page) {
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "리포트를 저장했어요" })).toBeVisible();
  await page.getByRole("button", { name: "포털에 공개", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "문자는 보내지 않았어요" })).toBeVisible();
  await expect(page.getByRole("button", { name: "리포트 보내기", exact: true })).toBeVisible();
}

for (const width of [1280, 768, 390]) {
  test(`${width}px 중간 리포트 블록은 화면 안에 정렬되고 지표 패널에 제안값과 근거가 보인다`, async ({ page }) => {
    await page.setViewportSize({ width, height: heights[width] });
    await installReportBlockMock(page);
    await openReport(page, "중간"); await start(page);
    const scores = frame(page, "목표별 도달");
    await expect(scores.getByText("관련 챕터 12페이지 중 9페이지 정답·읽음 완료")).toBeVisible();
    await expect(scores.getByText("계산할 자료가 없어요. 직접 정해 주세요.")).toBeVisible();
    await expect(frame(page, "학습 지표").getByText("정규 11회 중 출석 8·지각 1·결석 1·미확인 1")).toBeVisible();
    await scores.getByLabel("반복문으로 같은 동작을 줄인다 확정 단계").selectOption("4");
    await expect(scores.getByLabel("반복문으로 같은 동작을 줄인다 제안값과 다른 이유")).toBeVisible();
    await page.getByRole("button", { name: "잘한 점 추가" }).click();
    await page.getByLabel("잘한 점 1번 내용").fill("반복되는 그림을 함수로 묶어 짧은 코드로 완성했습니다. 친구에게 방법을 설명해 주기도 했습니다.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const boxes = await page.locator("section[data-block-index]").evaluateAll(nodes => nodes.map(node => { const b = node.getBoundingClientRect(); return { left: b.left, right: b.right, width: b.width }; }));
    expect(boxes.length).toBe(4);
    expect(boxes.every(box => box.left >= 0 && box.right <= width)).toBe(true);
    expect(new Set(boxes.map(box => Math.round(box.width))).size).toBe(1);
    // Within one score row the suggestion and the confirmed value start on the same line from 768px up.
    const row = scores.locator("li").first();
    const auto = await row.getByText("자동 제안값").boundingBox(), label = await row.getByText("반복문으로 같은 동작을 줄인다 확정 단계").boundingBox();
    expect(auto && label).toBeTruthy();
    if (width >= 768) expect(Math.abs(auto!.y - label!.y)).toBeLessThan(12);
    const actions = await page.getByRole("button", { name: "리포트 저장", exact: true }).boundingBox();
    expect(actions!.y + actions!.height).toBeLessThanOrEqual(heights[width]);
    if (process.env.CAPTURE_DIR) { await mkdir(process.env.CAPTURE_DIR, { recursive: true }); await page.addStyleTag({ content: "[data-report-footer] { position: static !important; }" }); await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: `${process.env.CAPTURE_DIR}/report-block-editor-${width}.png`, fullPage: true }); }
  });
}

test("학기 초 리포트는 수업 소개·목표·관찰을 저장하고 공개한다", async ({ page }) => {
  const mock = await installReportBlockMock(page);
  await openReport(page, "학기 초"); await start(page);
  await expect(page.getByRole("textbox", { name: "수업 소개 내용", exact: true })).toHaveValue("블록 코딩으로 시작해 파이썬 기초 문법까지 다루는 수업이에요.");
  await expect(frame(page, "이번 학기 학습 목표").getByText("반복문으로 같은 동작을 줄인다")).toBeVisible();
  await expect(frame(page, "검토자 메모").getByText("보호자에게 보이지 않음")).toBeVisible();
  await page.getByLabel("이번 학기 학습 목표 · 학생별 한마디").fill("반복문을 가장 기대하고 있어요.");
  await page.getByRole("textbox", { name: "첫 수업 관찰 내용", exact: true }).fill("첫 두 주 동안 블록을 직접 조립하며 질문을 많이 했습니다.");
  await frame(page, "출결").getByLabel("이 리포트에서는 보호자에게 숨기기").check();
  await saveAndPublish(page);
  const put = mock.calls.find(call => call.path.endsWith("/phases/BEGINNING/content"));
  expect(put?.body).toMatchObject({ version: 0, blocks: [{ key: "classIntro", hidden: false }, { key: "goals", value: { studentNote: "반복문을 가장 기대하고 있어요." } }, { key: "plan" }, { key: "attendance", hidden: true, value: {} }, { key: "memo", value: { text: "" } }] });
  expect(JSON.stringify(put?.body)).not.toContain("source");
  expect(mock.calls.find(call => call.path.endsWith("/publish"))?.body).toEqual({ expectedVersion: 1 });
});

test("중간 리포트는 제안값과 다른 확정값에 사유를 요구하고 잘한 점·보완할 점과 함께 공개한다", async ({ page }) => {
  const mock = await installReportBlockMock(page);
  await openReport(page, "중간"); await start(page);
  const scores = frame(page, "목표별 도달");
  await scores.getByLabel("반복문으로 같은 동작을 줄인다 확정 단계").selectOption("4");
  await scores.getByLabel("조건에 따라 다르게 움직인다 확정 단계").selectOption("2");
  for (const metric of ["출석률", "교안 진도"]) await frame(page, "학습 지표").locator("li").filter({ hasText: metric }).getByRole("button", { name: "제안값 사용" }).click();
  await page.getByRole("button", { name: "잘한 점 추가" }).click();
  await page.getByLabel("잘한 점 1번 내용").fill("반복문으로 별 모양을 스스로 완성했습니다.");
  await page.getByLabel("잘한 점 1번 관련 목표").selectOption("loop");
  await page.getByRole("button", { name: "보완할 점 추가" }).click();
  await page.getByLabel("보완할 점 1번 보완할 점").fill("조건이 둘 이상이면 순서를 헷갈립니다.");
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await expect(scores).toContainText("1번 항목: 자동 제안값과 다르게 정한 사유를 입력해 주세요.");
  await expect(frame(page, "보완할 점")).toContainText("1번 항목: 보완 방법을 입력해 주세요.");
  await expect(scores.getByLabel("반복문으로 같은 동작을 줄인다 제안값과 다른 이유")).toHaveAttribute("aria-invalid", "true");
  expect(mock.calls.filter(call => call.method === "PUT")).toHaveLength(0);
  await scores.getByLabel("반복문으로 같은 동작을 줄인다 제안값과 다른 이유").fill("과제를 직접 확인했어요.");
  await page.getByLabel("보완할 점 1번 지도 방법").fill("조건을 표로 먼저 정리하게 합니다.");
  await saveAndPublish(page);
  const blocks = mock.calls.find(call => call.method === "PUT")?.body?.blocks as { value: Record<string, unknown> }[];
  expect(blocks[0].value).toEqual({ items: [{ goalKey: "loop", value: 4, reason: "과제를 직접 확인했어요.", comment: "" }, { goalKey: "branch", value: 2, reason: null, comment: "" }] });
  expect(blocks[1].value).toEqual({ items: [{ metric: "ATTENDANCE", value: 90, reason: null }, { metric: "LESSON_PROGRESS", value: 75, reason: null }] });
  await expect(scores).toContainText("저장한 값 기준 도달률 50% · 도달 1/2개");
});

test("마무리 리포트는 총평·점수·성과를 저장하고 공개한다", async ({ page }) => {
  const mock = await installReportBlockMock(page);
  await openReport(page, "마무리"); await start(page);
  await page.getByRole("textbox", { name: "총평 내용", exact: true }).fill("한 학기 동안 꾸준히 프로젝트를 완성했습니다.");
  const scores = frame(page, "목표 점수");
  await scores.locator("li").first().getByRole("button", { name: "제안값 사용" }).click();
  await scores.getByLabel("조건에 따라 다르게 움직인다 확정값(점)").fill("90");
  await frame(page, "이번 학기 성과").getByRole("checkbox", { name: /미로 탈출 게임/ }).check();
  await frame(page, "이번 학기 성과").getByRole("checkbox", { name: /코딩 기초 2급/ }).check();
  await page.getByRole("button", { name: "성과 직접 추가" }).click();
  await page.getByLabel("이번 학기 성과 직접 추가 1번 제목").fill("교내 발표회 참여");
  await expect(frame(page, "학기 출결")).toContainText("정규 회차");
  await saveAndPublish(page);
  const blocks = mock.calls.find(call => call.method === "PUT")?.body?.blocks as { value: Record<string, unknown> }[];
  expect(blocks[1].value).toEqual({ items: [{ goalKey: "loop", value: 75, reason: null, comment: "" }, { goalKey: "branch", value: 90, reason: null, comment: "" }] });
  expect(blocks[2].value).toEqual({ works: [701], certifications: [801], contests: [], extra: [{ title: "교내 발표회 참여", description: "" }] });
});

test("서버 검증·공개 누락 오류는 해당 블록에 표시하고 초점을 옮긴다", async ({ page }) => {
  await installReportBlockMock(page);
  await openReport(page, "학기 초"); await start(page);
  await page.getByRole("textbox", { name: "첫 수업 관찰 내용", exact: true }).fill("금지어가 들어간 문장");
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  const plan = frame(page, "첫 수업 관찰");
  await expect(plan).toContainText("보호자에게 보낼 수 없는 표현이 있어요.");
  await expect(plan).toHaveAttribute("data-report-error", "");
  await expect(plan.getByRole("textbox", { name: "첫 수업 관찰 내용", exact: true })).toBeFocused();
  await expect(page.getByRole("alert")).toContainText("표시한 섹션을 고친 뒤 다시 저장해 주세요");
  await plan.getByRole("textbox", { name: "첫 수업 관찰 내용", exact: true }).fill(" ");
  await expect(plan).not.toHaveAttribute("data-report-error", "");
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "리포트를 저장했어요" })).toBeVisible();
  await page.getByRole("button", { name: "포털에 공개", exact: true }).click();
  await expect(plan).toContainText("필수 섹션을 채운 뒤 공개해 주세요.");
  await expect(page.getByRole("alert")).toContainText("필수 섹션을 채운 뒤 공개해 주세요");
});

test("다른 곳에서 먼저 저장하면 최신본과 비교하고, 재계산과 유형 이동에도 입력을 지킨다", async ({ page }) => {
  const mock = await installReportBlockMock(page);
  await openReport(page, "마무리"); await start(page);
  const summary = page.getByRole("textbox", { name: "총평 내용", exact: true });
  await summary.fill("내가 쓴 총평");
  await phaseTab(page, "학기 초").click();
  await expect(page.getByRole("dialog", { name: "작성 중인 내용이 있어요" })).toBeVisible();
  await page.getByRole("button", { name: "계속 작성", exact: true }).click();
  await expect(summary).toHaveValue("내가 쓴 총평");

  await page.getByLabel("집계 시작일").fill("2026-09-01");
  await page.getByRole("button", { name: "자동 제안값 다시 계산" }).click();
  await expect(page.getByRole("status").filter({ hasText: "입력한 값과 문구는 그대로 있어요" })).toBeVisible();
  await expect(summary).toHaveValue("내가 쓴 총평");
  expect(mock.calls.find(call => call.path.endsWith("/metrics/refresh"))?.body).toEqual({ from: "2026-09-01", through: "2026-10-16", expectedVersion: 0 });

  const saved = mock.state.reports.ENDING as { version: number; document: { blocks: { value: Record<string, unknown> }[] } };
  saved.version += 1; saved.document.blocks[0].value = { text: "다른 선생님이 저장한 총평" };
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("입력한 내용은 그대로 있어요");
  const compare = page.getByRole("region", { name: "최신 작성본과 비교" });
  await expect(compare).toContainText("내가 쓴 총평");
  await expect(compare).toContainText("다른 선생님이 저장한 총평");
  await expect(summary).toHaveValue("내가 쓴 총평");
  await page.getByRole("button", { name: "내 입력으로 계속 작성" }).click();
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "리포트를 저장했어요" })).toBeVisible();
  expect(mock.calls.filter(call => call.method === "PUT").at(-1)?.body?.version).toBe(2);
});

test("기존 세 칸 리포트는 기존 편집기로 열고, 양식이 없으면 세 칸 형식을 고를 수 있으며, 반려 사유를 읽기 전용으로 보여 준다", async ({ page }) => {
  const mock = await installReportBlockMock(page, { existing: { ENDING: "legacy" }, missingTemplate: ["BEGINNING"] });
  await openReport(page, "마무리");
  await expect(page.getByLabel("학습 (필수)", { exact: true })).toHaveValue("기존 형식 학습");
  await expect(page.getByText("마무리 · 기존 세 칸 형식")).toBeVisible();
  await phaseTab(page, "학기 초").click();
  await page.getByRole("button", { name: "양식으로 작성 시작", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("게시된 리포트 양식이 없어요");
  await page.getByRole("button", { name: "기존 세 칸 형식으로 작성", exact: true }).click();
  await expect(page.getByLabel("학습 (필수)", { exact: true })).toHaveValue("");

  await phaseTab(page, "중간").click();
  await page.getByRole("button", { name: "양식으로 작성 시작", exact: true }).click();
  mock.rejected("MIDDLE", "출결 기간을 다시 확인해 주세요.");
  await phaseTab(page, "학기 초").click(); await phaseTab(page, "중간").click();
  const review = page.getByRole("region", { name: "반려 사유" });
  await expect(review).toContainText("출결 기간을 다시 확인해 주세요.");
  await expect(review.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "포털에 공개", exact: true })).toBeDisabled();
  await expect(page.getByText("반려된 리포트는 내용을 고쳐 저장한 뒤 공개할 수 있어요.")).toBeVisible();
});
