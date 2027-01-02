import { mkdir } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installReportBlockMock } from "./support/report-block-fixture";

const heights: Record<number, number> = { 1280: 720, 768: 1024, 390: 844 };
const phaseTab = (page: Page, name: "학기 초" | "학기 중" | "학기 마무리") => page.getByRole("group", { name: "리포트 유형" }).getByRole("button", { name, exact: true });
const frame = (page: Page, label: string) => page.locator("section[data-block-index]").filter({ has: page.getByRole("heading", { name: label, exact: true }) });

async function openReport(page: Page, phase: "학기 초" | "학기 중" | "학기 마무리") {
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "포털 리포트", exact: true }).click();
  await phaseTab(page, phase).click();
}
async function start(page: Page) {
  await page.getByRole("button", { name: "작성하기", exact: true }).click();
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
    await openReport(page, "학기 중"); await start(page);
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
    const auto = await row.getByText("자동 제안값").boundingBox(), label = await row.getByText("확정 단계", { exact: true }).boundingBox();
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
  // base.css animates input border-color only without a reduced-motion preference; read settled colors.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const mock = await installReportBlockMock(page);
  await openReport(page, "학기 중"); await start(page);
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
  const reasonInput = scores.getByLabel("반복문으로 같은 동작을 줄인다 제안값과 다른 이유");
  await expect(reasonInput).toBeFocused();
  const describedBy = await reasonInput.getAttribute("aria-describedby");
  await expect(page.locator(`[id="${describedBy}"]`)).toHaveText("자동 제안값과 다르게 정한 사유를 입력해 주세요.");
  await expect(page.getByLabel("보완할 점 1번 지도 방법")).toHaveAccessibleDescription("보완 방법을 입력해 주세요.");
  const borders = await page.evaluate(() => {
    const probe = document.body.appendChild(Object.assign(document.createElement("div"), { style: "border: 1px solid var(--error)" }));
    const error = getComputedStyle(probe).borderTopColor; probe.remove();
    const color = (node: Element) => getComputedStyle(node).borderTopColor;
    return { error, invalid: [...document.querySelectorAll("[aria-invalid='true']")].map(color), valid: color(document.querySelector("textarea:not([aria-invalid])")!) };
  });
  expect(borders.invalid).toEqual([borders.error, borders.error]);
  expect(borders.valid).not.toBe(borders.error);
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
  await openReport(page, "학기 마무리"); await start(page);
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
  await openReport(page, "학기 마무리"); await start(page);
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
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await expect(page.getByRole("heading", { name: "최신 작성본과 비교" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "최신 작성본과 비교" })).toBeInViewport();
  await expect(page.getByRole("alert").filter({ hasText: "다른 곳에서 먼저 저장한" })).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#report-footer-note")).toHaveText("최신 작성본과 비교한 뒤 계속할 수 있어요.");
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
  await openReport(page, "학기 마무리");
  await expect(page.getByLabel("학습 (필수)", { exact: true })).toHaveValue("기존 형식 학습");
  await expect(page.getByText("학기 마무리 · 기존 세 칸 형식")).toBeVisible();
  await phaseTab(page, "학기 초").click();
  await page.getByRole("button", { name: "작성하기", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("게시된 리포트 양식이 없어요");
  await page.getByRole("button", { name: "기존 세 칸 형식으로 작성", exact: true }).click();
  await expect(page.getByLabel("학습 (필수)", { exact: true })).toHaveValue("");

  await phaseTab(page, "학기 중").click();
  await page.getByRole("button", { name: "작성하기", exact: true }).click();
  mock.rejected("MIDDLE", "출결 기간을 다시 확인해 주세요.");
  await phaseTab(page, "학기 초").click(); await phaseTab(page, "학기 중").click();
  const review = page.getByRole("region", { name: "반려 사유" });
  await expect(review).toContainText("출결 기간을 다시 확인해 주세요.");
  await expect(review.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "포털에 공개", exact: true })).toBeDisabled();
  await expect(page.getByText("반려된 리포트는 내용을 고쳐 저장한 뒤 공개할 수 있어요.")).toBeVisible();
});

test("저장 충돌 비교는 보호자 숨김과 고른 성과까지 보여 준다", async ({ page }) => {
  const mock = await installReportBlockMock(page);
  await openReport(page, "학기 마무리"); await start(page);
  await frame(page, "이번 학기 성과").getByRole("checkbox", { name: /미로 탈출 게임/ }).check();
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "리포트를 저장했어요" })).toBeVisible();
  const saved = mock.state.reports.ENDING as { version: number; document: { blocks: { hidden: boolean; value: Record<string, unknown> }[] } };
  saved.version += 1; saved.document.blocks[2] = { ...saved.document.blocks[2], hidden: true, value: { works: [702], certifications: [], contests: [], extra: [] } };
  await page.getByRole("textbox", { name: "총평 내용", exact: true }).fill("내 총평");
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  const compare = page.getByRole("region", { name: "최신 작성본과 비교" });
  const row = compare.locator("dl > div").filter({ hasText: "이번 학기 성과" });
  await expect(row).toContainText("작품 미로 탈출 게임");
  await expect(row).toContainText("작품 거북이 그림 · 보호자에게 숨김");
  await page.getByRole("button", { name: "최신 내용 사용" }).click();
  await expect(frame(page, "이번 학기 성과").getByLabel("이 리포트에서는 보호자에게 숨기기")).toBeChecked();
});

test("충돌 뒤 최신본을 고르면 적용된 집계 기간으로 맞추고, 다시 계산하지 않은 기간으로는 공개하지 않는다", async ({ page }) => {
  const mock = await installReportBlockMock(page);
  await openReport(page, "학기 마무리"); await start(page);
  await page.getByRole("textbox", { name: "총평 내용", exact: true }).fill("내 총평");
  const saved = mock.state.reports.ENDING as { version: number; document: { period: { from: string; through: string } } };
  saved.version += 1; saved.document.period = { from: "2026-09-01", through: "2026-10-16" };
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  const compare = page.getByRole("region", { name: "최신 작성본과 비교" });
  await expect(compare.locator("dl > div").filter({ hasText: "집계 기간" })).toContainText("2026-08-01 ~ 2026-10-16");
  await expect(compare.locator("dl > div").filter({ hasText: "집계 기간" })).toContainText("2026-09-01 ~ 2026-10-16");
  await page.getByRole("button", { name: "최신 내용 사용" }).click();
  await expect(page.getByLabel("집계 시작일")).toHaveValue("2026-09-01");
  await expect(page.getByTestId("report-applied-period")).toHaveText("적용된 기간 2026-09-01 ~ 2026-10-16");
  const publish = page.getByRole("button", { name: "포털에 공개", exact: true });
  await expect(publish).toBeEnabled();
  await page.getByLabel("집계 시작일").fill("2026-08-15");
  await expect(publish).toBeDisabled();
  await expect(page.locator("#report-footer-note")).toContainText("집계 기간을 바꿨어요");
  await page.getByLabel("집계 시작일").fill("2026-09-01");
  await expect(publish).toBeEnabled();
});

test("세 칸으로 쓰던 중 다른 곳에서 양식 리포트를 만들면 입력을 보여 주고 복사한 뒤 양식 리포트로 옮긴다", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const mock = await installReportBlockMock(page, { missingTemplate: ["BEGINNING"] });
  await openReport(page, "학기 초");
  await page.getByRole("button", { name: "작성하기", exact: true }).click();
  await expect(page.getByRole("button", { name: "작성하기", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "기존 세 칸 형식으로 작성", exact: true }).click();
  for (const label of ["학습", "성장", "다음 방향"]) await page.getByLabel(`${label} (필수)`, { exact: true }).fill(`${label}: 세 칸으로 쓴 내용`);
  mock.createdElsewhere("BEGINNING");
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  const heading = page.getByRole("heading", { name: "양식 리포트가 먼저 만들어졌어요" });
  await expect(heading).toBeFocused();
  await expect(page.getByTestId("legacy-replaced-text")).toContainText("성장: 세 칸으로 쓴 내용");
  await expect(page.getByLabel("학습 (필수)", { exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "리포트 저장", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "작성한 내용 복사" }).click();
  await expect(page.getByRole("status").filter({ hasText: "작성한 내용을 복사했어요" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("[다음 방향]\n다음 방향: 세 칸으로 쓴 내용");
  await page.getByRole("button", { name: "양식 리포트 열기 (이 입력은 닫혀요)" }).click();
  await expect(page.getByRole("heading", { name: "샘플학생01 · 학기 초 리포트" })).toBeVisible();
});

test("세 칸 리포트도 반려 사유와 검토 필수 조건을 보여 주고, 서버의 공개 거절을 버전 충돌로 다루지 않는다", async ({ page }) => {
  const mock = await installReportBlockMock(page, { existing: { ENDING: "legacy" } });
  const legacy = mock.state.reports.ENDING as Record<string, unknown>;
  Object.assign(legacy, { status: "CHANGES_REQUESTED", reviewComment: "작품 설명을 보태 주세요." });
  await openReport(page, "학기 마무리");
  await expect(page.getByRole("region", { name: "반려 사유" })).toContainText("작품 설명을 보태 주세요.");
  await expect(page.getByRole("button", { name: "포털에 공개", exact: true })).toBeDisabled();
  await expect(page.getByText("반려된 리포트는 내용을 고쳐 저장한 뒤 공개할 수 있어요.")).toBeVisible();

  Object.assign(legacy, { status: "DRAFT", reviewComment: null, reviewRequired: true });
  await phaseTab(page, "학기 초").click(); await phaseTab(page, "학기 마무리").click();
  await expect(page.getByRole("button", { name: "포털에 공개", exact: true })).toBeDisabled();
  await expect(page.getByText("이 유형은 관리자 검토를 마친 뒤 공개할 수 있어요.")).toBeVisible();

  Object.assign(legacy, { reviewRequired: false });
  await phaseTab(page, "학기 초").click(); await phaseTab(page, "학기 마무리").click();
  mock.state.nextFailure = { status: 409, body: { code: "PORTAL_REPORT_REVIEW_REQUIRED", message: "검토 필요" } };
  await page.getByRole("button", { name: "포털에 공개", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("관리자 검토를 마친 뒤 공개할 수 있어요");
  await expect(page.getByRole("heading", { name: "최신 작성본 확인" })).toHaveCount(0);
});

test("적용된 기간이 없는 초안도 처음 날짜와 달라지면 다시 계산하기 전까지 공개하지 않는다", async ({ page }) => {
  const mock = await installReportBlockMock(page, { withoutPeriod: ["BEGINNING"] });
  await openReport(page, "학기 초"); await start(page);
  await page.getByRole("textbox", { name: "수업 소개 내용", exact: true }).fill("이번 학기에는 반복문을 배워요.");
  await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "리포트를 저장했어요" })).toBeVisible();
  const applied = page.getByTestId("report-applied-period"), publish = page.getByRole("button", { name: "포털에 공개", exact: true });
  await expect(applied).toHaveText("아직 적용된 기간이 없어요.");
  const start0 = await page.getByLabel("집계 시작일").inputValue();
  await expect(publish).toBeEnabled();
  await page.getByLabel("집계 시작일").fill("2026-09-15");
  await expect(applied).toHaveText("아직 적용된 기간이 없어요. · 바꾼 날짜는 다시 계산해야 적용돼요.");
  await expect(publish).toBeDisabled();
  await expect(page.locator("#report-footer-note")).toContainText("집계 기간을 바꿨어요");
  await page.getByLabel("집계 시작일").fill(start0);
  await expect(publish).toBeEnabled();
  await page.getByLabel("집계 시작일").fill("2026-09-15");
  await page.getByRole("button", { name: "자동 제안값 다시 계산" }).click();
  await expect(applied).toContainText("적용된 기간 2026-09-15 ~");
  await expect(publish).toBeEnabled();
  expect(mock.calls.some(call => call.path.endsWith("/publish"))).toBe(false);
});

const evidence = [
  { collectionId: 1, collectionTitle: "기초 프로그래밍", title: "반복문 활용", level: 3, label: "스스로 적용", note: "두 번째 시도에서 범위를 수정함", confirmedAt: "2027-01-02T03:00:00Z" },
  { collectionId: 2, collectionTitle: "게임 만들기", title: "조건 구분", level: 2, label: "도움을 받아 적용", note: null, confirmedAt: "2027-01-01T03:00:00Z" },
];

for (const width of [1280, 768, 390]) {
  test(`${width}px 확정 평가 중 선택한 문구만 기존 초안에 추가하고 메모는 저장하지 않는다`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: heights[width] });
    const mock = await installReportBlockMock(page);
    await page.route("**/feedback/enrollments/51/learning-evidence?semesterId=101", route => route.fulfill({ json: { items: evidence } }));
    await openReport(page, "학기 초"); await start(page);
    const text = page.getByRole("textbox", { name: "첫 수업 관찰 내용", exact: true });
    await text.fill("기존 내용");
    const writes = () => mock.calls.filter(c => c.method !== "GET");
    const before = writes().length;
    const trigger = page.getByRole("button", { name: "역량 평가 불러오기" });
    await trigger.press("Enter");
    const dialog = page.getByRole("dialog", { name: "확정한 역량 평가" });
    const add = dialog.getByRole("button", { name: /초안에 추가/ });
    await expect(add).toBeDisabled();
    await dialog.getByRole("checkbox", { name: /두 번째 시도/ }).press("Space");
    await expect(add).toBeEnabled();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`evidence-${width}.png`), animations: "disabled" });
    await add.press("Enter");
    await expect(trigger).toBeFocused();
    await expect(text).toHaveValue("기존 내용\n반복문 활용 — 스스로 적용");
    expect(writes()).toHaveLength(before);
    await page.getByRole("button", { name: "리포트 저장", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "리포트를 저장했어요" })).toBeVisible();
    const saved = JSON.stringify(writes().slice(before));
    expect(saved).toContain("반복문 활용 — 스스로 적용");
    expect(saved).not.toContain("두 번째 시도");
    expect(saved).not.toContain("publish");
  });
}

test("기존 형식에서도 권한 오류·조회 실패·빈 목록과 글자 수 초과 시 내용을 보존한다", async ({ page }) => {
  await installReportBlockMock(page, { existing: { ENDING: "legacy" } });
  let status = 403, empty = true;
  await page.route("**/feedback/enrollments/51/learning-evidence?semesterId=101", route => route.fulfill({ status, json: { items: empty ? [] : evidence } }));
  await openReport(page, "학기 마무리");
  const trigger = page.getByRole("button", { name: "역량 평가 불러오기" });
  const text = page.getByLabel("학습 (필수)", { exact: true });
  await trigger.click();
  await expect(page.getByText("이 수강의 평가를 볼 수 없습니다.")).toBeVisible();
  await page.keyboard.press("Escape");
  status = 500;
  await trigger.click();
  await expect(page.getByText("평가를 불러오지 못했습니다.")).toBeVisible();
  status = 200;
  await page.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(page.getByText("이번 학기에 확정한 역량 평가가 없습니다.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(text).toHaveValue("기존 형식 학습");
  empty = false;
  await text.fill("가".repeat(1000));
  await trigger.click();
  await page.getByRole("checkbox", { name: /반복문 활용/ }).check();
  await expect(page.getByRole("button", { name: /초안에 추가/ })).toBeDisabled();
  await page.getByRole("dialog").getByRole("button", { name: "취소" }).click();
  await expect(text).toHaveValue("가".repeat(1000));
  await text.fill("직접 작성");
  await trigger.click();
  await page.getByRole("checkbox", { name: /조건 구분/ }).check();
  await page.getByRole("button", { name: /초안에 추가/ }).click();
  await expect(text).toHaveValue("직접 작성\n조건 구분 — 도움을 받아 적용");
});

test("학기 중 평가를 보완할 점에 넣어도 지도 방법과 잘한 점을 유지한다", async ({ page }) => {
  await installReportBlockMock(page);
  await page.route("**/feedback/enrollments/51/learning-evidence?semesterId=101", route => route.fulfill({ json: { items: evidence } }));
  await openReport(page, "학기 중"); await start(page);
  await page.getByRole("button", { name: "잘한 점 추가" }).click();
  await page.getByLabel("잘한 점 1번 내용").fill("반복문을 잘 활용합니다.");
  await page.getByRole("button", { name: "보완할 점 추가" }).click();
  await page.getByLabel("보완할 점 1번 지도 방법").fill("조건식을 나눠 봅니다.");
  await frame(page, "보완할 점").getByRole("button", { name: "역량 평가 불러오기" }).click();
  await page.getByRole("checkbox", { name: /조건 구분/ }).check();
  await page.getByRole("button", { name: /초안에 추가/ }).click();
  await expect(page.getByLabel("보완할 점 1번 보완할 점")).toHaveValue("조건 구분 — 도움을 받아 적용");
  await expect(page.getByLabel("보완할 점 1번 지도 방법")).toHaveValue("조건식을 나눠 봅니다.");
  await expect(page.getByLabel("잘한 점 1번 내용")).toHaveValue("반복문을 잘 활용합니다.");
});
