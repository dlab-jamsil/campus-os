import { expect, test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { blockReport, middleBlockReport } from "./support/parent-block-report-fixture";
import { enterParent, installParentMock } from "./support/parent-fixture";
import { readPdfOutline, readPdfStructure, structFind, structPages, type PdfStructNode } from "./support/pdf-outline";

const shotDir = process.env.PARENT_REPORT_SHOTS;
const viewports = [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }];
// A linked work proves that link URLs stay off paper.
const printReport = { ...blockReport, approvedWorks: blockReport.approvedWorks.map(work => ({ ...work, sourceUrl: "https://example.test/works/21" })) };
const blockLabels = ["이번 학기 출결", "학습 지표", "학기 목표 도달", "잘한 점", "다음 학기에 함께 채울 점", "이번 학기 성과", "선생님 한마디"];
// @page A4 with 16mm top/bottom and 14mm side margins; 1 CSS px = 0.75pt.
const mm = 72 / 25.4, bottomMargin = 16 * mm, contentWidthPx = Math.floor((210 - 28) * mm / 0.75);

const reportOf = (page: Page) => page.locator("article").filter({ has: page.getByRole("heading", { name: "마무리 리포트", level: 3 }) });

/** Pages are cut only between whole items: every list item sits on one page and a block heading shares its page with what follows. */
function expectWholeItems(pdf: Buffer) {
  const tree = readPdfStructure(pdf);
  expect(tree).not.toBeNull();
  const items = structFind(tree!, "LI");
  expect(items.length).toBeGreaterThan(0);
  items.forEach((item, i) => expect(structPages(item), `목록 항목 ${i + 1}`).toHaveLength(1));
  const walk = (node: PdfStructNode) => node.children.forEach((child, i) => {
    const next = node.children[i + 1];
    if (child.type === "H4" && next) expect(Math.min(...structPages(next)), "블록 제목 다음 내용").toBe(Math.max(...structPages(child)));
    walk(child);
  });
  walk(tree!);
  return { tree: tree!, items };
}

async function openReport(page: Page, others: unknown[] = []) {
  await page.addInitScript(() => {
    const calls: string[] = [];
    Object.assign(window, { printCalls: calls });
    window.print = () => { calls.push(document.title); };
  });
  await installParentMock(page, { latestReport: printReport });
  await page.route("**/api/v1/parent/reports?*", route => route.fulfill({ json: { items: [printReport, ...others], total: 1 + others.length, page: 0, size: 20 } }));
  await enterParent(page, "/parent/reports");
  await expect(reportOf(page)).toBeVisible();
}

// Full-page captures repeat the fixed tab bar over content; release it only while capturing.
async function capture(page: Page, path: string) {
  const nav = page.getByRole("navigation", { name: "학부모 메뉴" });
  await nav.evaluate(node => { node.style.position = "static"; });
  await page.screenshot({ path, fullPage: true });
  await nav.evaluate(node => { node.style.position = ""; });
}

for (const viewport of viewports) test(`${viewport.width}px 리포트 상세에서 인쇄 창을 열고 PDF로 저장하는 방법을 안내한다`, async ({ page }) => {
  await page.setViewportSize(viewport);
  await openReport(page);
  const report = reportOf(page);
  const button = report.getByRole("button", { name: "인쇄·PDF 저장" });
  await expect(button).toHaveAccessibleDescription("인쇄 창에서 대상을 ‘PDF로 저장’으로 고르면 파일로 보관할 수 있어요.");
  await expect(report.getByText("예시 학원 · 테스트학생")).toBeHidden();
  const [box, author, article] = await Promise.all([button.boundingBox(), report.getByText("테스트강사 선생님 ·").boundingBox(), report.boundingBox()]);
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(box!.y).toBeGreaterThan(author!.y + author!.height);
  expect(box!.x + box!.width).toBeLessThanOrEqual(article!.x + article!.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (shotDir) { await page.evaluate(() => window.scrollTo(0, 0)); await capture(page, `${shotDir}/222-report-${viewport.width}.png`); }

  const title = await page.title();
  await button.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printCalls: string[] }).printCalls)).toEqual(["테스트학생 2026 가을학기 마무리 리포트"]);
  await expect(button).toBeEnabled();
  expect(await page.title()).toBe(title);
});

test("인쇄본은 탐색 UI·연락처·링크 없이 A4에 블록을 자르지 않고 담는다", async ({ page }) => {
  await page.setViewportSize({ width: contentWidthPx, height: 1000 });
  await openReport(page);
  await page.emulateMedia({ media: "print" });
  const report = reportOf(page);
  for (const hidden of [page.getByRole("button", { name: "나가기" }), page.getByRole("link", { name: "본문 바로가기" }), page.getByRole("navigation", { name: "학부모 메뉴" }), page.getByRole("region", { name: "학원에 문의" }), page.getByRole("button", { name: "리포트 선택" }), page.getByRole("heading", { name: "다음 리포트 안내" }), report.getByRole("button", { name: "인쇄·PDF 저장" }), report.getByText("PDF로 저장")]) await expect(hidden).toBeHidden();
  await expect(report.getByText("예시 학원 · 테스트학생")).toBeVisible();
  await expect(report.locator("a:visible, button:visible")).toHaveCount(0);
  await expect(report.getByRole("heading", { name: "날씨 알림 프로그램" })).toBeVisible();
  // Results read without color: rate as a number, each goal as a word, badges outlined, decorative bars gone.
  const goals = report.locator('[data-block-type="GOAL_SCORES"]');
  await expect(goals).toContainText("목표 도달률67%");
  await expect(goals.locator(".status-badge")).toHaveText(["도달", "도달", "연습 중"]);
  for (const badge of await goals.locator(".status-badge").all()) expect(await badge.evaluate(node => getComputedStyle(node).borderTopStyle)).toBe("solid");
  await expect(goals.locator('[aria-hidden="true"]:visible')).toHaveCount(0);

  const blocks = await report.locator("[data-block-type]").evaluateAll(nodes => nodes.map(node => ({ label: node.querySelector("h4")!.textContent!, height: node.getBoundingClientRect().height, breakInside: getComputedStyle(node).breakInside })));
  expect(blocks.map(block => block.label)).toEqual(blockLabels);
  // Short blocks move whole; longer ones may continue but keep each goal or card whole.
  expect(blocks.filter(block => block.breakInside === "avoid").map(block => block.label)).toEqual(["학습 지표"]);
  expect(await report.locator('[data-block-type="ATTENDANCE"] dl').evaluate(node => getComputedStyle(node).breakInside)).toBe("avoid");
  expect(await goals.locator("li").evaluateAll(nodes => nodes.map(node => getComputedStyle(node).breakInside))).toEqual(["avoid", "avoid", "avoid"]);

  // Printing opens the folded attendance records and closes them again afterwards.
  const records = report.locator('[data-block-type="ATTENDANCE"] details');
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(records).toHaveJSProperty("open", true);
  await expect(records).toContainText("11회차 · 출석");
  expect(await records.locator("summary").evaluate(node => getComputedStyle(node, "::after").content)).toBe("none");
  const pdf = await page.pdf({ preferCSSPageSize: true, outline: true, tagged: true });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(records).toHaveJSProperty("open", false);
  if (shotDir) writeFileSync(`${shotDir}/222-print.pdf`, pdf);
  const outline = readPdfOutline(pdf);
  expect(outline.pageHeight).toBeCloseTo(297 * mm, 0);
  expect(outline.hasLinks).toBe(false);
  expect(pdf.includes("example.test")).toBe(false);
  const titles = outline.headings.map(heading => heading.title);
  for (const absent of ["학원에 문의", "다음 리포트 안내", "학습 리포트", "리포트 선택"]) expect(titles).not.toContain(absent);
  expect(titles).not.toContain("리포트");
  const title = outline.headings.find(heading => heading.title === "마무리 리포트");
  expect(title?.page).toBe(1);
  const printed = outline.headings.filter(heading => blockLabels.includes(heading.title) && heading.depth === title!.depth + 1);
  expect(printed.map(heading => heading.title)).toEqual(blockLabels);
  expect(outline.pageCount).toBeGreaterThan(1);
  expect(Math.max(...printed.map(heading => heading.page))).toBeGreaterThan(1);
  // The metrics block ends above the bottom margin of the page it starts on.
  expect(printed[1].top - blocks[1].height * 0.75, printed[1].title).toBeGreaterThanOrEqual(bottomMargin - 1);
  expectWholeItems(pdf);
});

test("한 쪽보다 긴 목표 블록은 여러 쪽으로 이어져도 목표마다 제목과 코멘트가 한 쪽에 남는다", async ({ page }) => {
  const scores = blockReport.blocks[2] as { value: { items: Array<{ title: string }> } };
  const items = Array.from({ length: 14 }, (_, i) => ({ ...scores.value.items[i % 3], goalKey: `goal-${i}`, title: `${i + 1}번째 목표 · ${scores.value.items[i % 3].title}`, comment: "오류 줄 번호부터 함께 보는 연습을 이어 갑니다.\n다음 수업에서도 같은 방식으로 확인합니다." }));
  const longReport = { ...printReport, id: 77, blocks: [blockReport.blocks[0], { ...blockReport.blocks[2], value: { ...(blockReport.blocks[2] as { value: object }).value, items } }, ...blockReport.blocks.slice(3)] };
  await page.setViewportSize({ width: contentWidthPx, height: 1000 });
  await installParentMock(page, { latestReport: longReport });
  await page.route("**/api/v1/parent/reports?*", route => route.fulfill({ json: { items: [longReport], total: 1, page: 0, size: 20 } }));
  await enterParent(page, "/parent/reports");
  await expect(page.locator('[data-block-type="GOAL_SCORES"] li')).toHaveCount(14);
  await page.emulateMedia({ media: "print" });
  const pdf = await page.pdf({ preferCSSPageSize: true, outline: true, tagged: true });
  if (shotDir) writeFileSync(`${shotDir}/222-print-long.pdf`, pdf);
  const { tree } = expectWholeItems(pdf);
  // The goal list itself runs across pages, so the per-goal rule is what keeps comments attached.
  const goalList = structFind(tree, "L").find(list => list.children.filter(child => child.type === "LI").length === 14);
  expect(goalList).toBeDefined();
  expect(structPages(goalList!).length).toBeGreaterThan(1);
});

test("인쇄 준비 중에 다른 리포트를 고르면 그 인쇄는 취소되고 새 리포트는 새 제목으로 인쇄된다", async ({ page }) => {
  // Hold font readiness so the first request is still preparing when the report changes.
  await page.addInitScript(() => {
    let release = () => {};
    const gate = new Promise<void>(resolve => { release = resolve; });
    Object.assign(window, { releaseFonts: () => release() });
    Object.defineProperty(document.fonts, "ready", { get: () => gate.then(() => document.fonts) });
  });
  await openReport(page, [middleBlockReport]);
  const printCalls = () => page.evaluate(() => (window as unknown as { printCalls: string[] }).printCalls);
  await reportOf(page).getByRole("button", { name: "인쇄·PDF 저장" }).click();
  await expect(page.getByRole("button", { name: "인쇄 준비 중…" })).toBeDisabled();
  await page.getByRole("button", { name: "리포트 선택", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /중간/ }).click();
  const middle = page.locator("article").filter({ has: page.getByRole("heading", { name: "중간 리포트", level: 3 }) });
  await expect(middle).toBeVisible();
  const button = middle.getByRole("button", { name: "인쇄·PDF 저장" });
  await expect(button).toBeEnabled();
  await page.evaluate(() => (window as unknown as { releaseFonts: () => void }).releaseFonts());
  await page.waitForTimeout(300);
  expect(await printCalls()).toEqual([]);
  await button.click();
  await expect.poll(printCalls).toEqual(["테스트학생 2026 겨울학기 중간 리포트"]);
});

test("리포트 선택 창을 연 채로 인쇄해도 창과 배경은 인쇄되지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: contentWidthPx, height: 1000 });
  await openReport(page, [middleBlockReport]);
  await page.getByRole("button", { name: "리포트 선택", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "리포트 선택" });
  await expect(dialog).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(dialog).toBeHidden();
  await expect(page.locator("body > .schedule-modal-backdrop")).toBeHidden();
  await expect(reportOf(page).getByRole("heading", { name: "이번 학기 출결" })).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  await expect(dialog).toBeVisible();
});

test("한 학기 출결 기록이 많아도 첫 쪽에 출결 블록이 시작되고 기록 줄은 쪽 경계에서 잘리지 않는다", async ({ page }) => {
  const entries = Array.from({ length: 24 }, (_, i) => ({ date: `2026-${String(9 + Math.floor(i / 8)).padStart(2, "0")}-${String(1 + (i % 8) * 3).padStart(2, "0")}`, sessionNumber: i + 1, status: i % 7 === 3 ? "ABSENT" : "PRESENT", makeupStatus: i % 7 === 3 ? "COMPLETED" : null }));
  const summary = { ...printReport.attendanceSummary, total: 24, present: 21, late: 0, absent: 3, completedMakeups: 3, entries };
  const busyReport = { ...printReport, id: 78, attendanceSummary: summary, blocks: [{ ...blockReport.blocks[0], value: { summary } }, ...blockReport.blocks.slice(1)] };
  await page.setViewportSize({ width: contentWidthPx, height: 1000 });
  await installParentMock(page, { latestReport: busyReport });
  await page.route("**/api/v1/parent/reports?*", route => route.fulfill({ json: { items: [busyReport], total: 1, page: 0, size: 20 } }));
  await enterParent(page, "/parent/reports");
  const records = page.locator('[data-block-type="ATTENDANCE"] details');
  await expect(records.locator("li")).toHaveCount(24);
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(records).toHaveJSProperty("open", true);
  const pdf = await page.pdf({ preferCSSPageSize: true, outline: true, tagged: true });
  if (shotDir) writeFileSync(`${shotDir}/222-print-attendance.pdf`, pdf);
  const headings = readPdfOutline(pdf).headings;
  // The first page holds the report header and the start of attendance, not the header alone.
  expect(headings.find(heading => heading.title === "이번 학기 출결")?.page).toBe(1);
  const { tree } = expectWholeItems(pdf);
  const recordList = structFind(tree, "L").find(list => list.children.filter(child => child.type === "LI").length === 24);
  expect(recordList).toBeDefined();
  expect(structPages(recordList!)[0]).toBe(1);
});
