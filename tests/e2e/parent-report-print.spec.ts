import { expect, test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { blockReport } from "./support/parent-block-report-fixture";
import { enterParent, installParentMock } from "./support/parent-fixture";
import { readPdfOutline } from "./support/pdf-outline";

const shotDir = process.env.PARENT_REPORT_SHOTS;
const viewports = [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }];
// A linked work proves that link URLs stay off paper.
const printReport = { ...blockReport, approvedWorks: blockReport.approvedWorks.map(work => ({ ...work, sourceUrl: "https://example.test/works/21" })) };
const blockLabels = ["이번 학기 출결", "학습 지표", "학기 목표 도달", "잘한 점", "다음 학기에 함께 채울 점", "이번 학기 성과", "선생님 한마디"];
// @page A4 with 16mm top/bottom and 14mm side margins; 1 CSS px = 0.75pt.
const mm = 72 / 25.4, bottomMargin = 16 * mm, contentWidthPx = Math.floor((210 - 28) * mm / 0.75);

const reportOf = (page: Page) => page.locator("article").filter({ has: page.getByRole("heading", { name: "마무리 리포트", level: 3 }) });

async function openReport(page: Page) {
  await page.addInitScript(() => {
    const calls: string[] = [];
    Object.assign(window, { printCalls: calls });
    window.print = () => { calls.push(document.title); };
  });
  await installParentMock(page, { latestReport: printReport });
  await page.route("**/api/v1/parent/reports?*", route => route.fulfill({ json: { items: [printReport], total: 1, page: 0, size: 20 } }));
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
  await expect(report.locator("a:visible, button:visible, details:visible")).toHaveCount(0);
  await expect(report.getByRole("heading", { name: "날씨 알림 프로그램" })).toBeVisible();
  // Results read without color: rate as a number, each goal as a word, badges outlined, decorative bars gone.
  const goals = report.locator('[data-block-type="GOAL_SCORES"]');
  await expect(goals).toContainText("목표 도달률67%");
  await expect(goals.locator(".status-badge")).toHaveText(["도달", "도달", "연습 중"]);
  for (const badge of await goals.locator(".status-badge").all()) expect(await badge.evaluate(node => getComputedStyle(node).borderTopStyle)).toBe("solid");
  await expect(goals.locator('[aria-hidden="true"]:visible')).toHaveCount(0);

  const blocks = await report.locator("[data-block-type]").evaluateAll(nodes => nodes.map(node => ({ label: node.querySelector("h4")!.textContent!, height: node.getBoundingClientRect().height, breakInside: getComputedStyle(node).breakInside })));
  expect(blocks.map(block => block.label)).toEqual(blockLabels);
  for (const block of blocks) expect(block.breakInside, block.label).toBe("avoid");

  const pdf = await page.pdf({ preferCSSPageSize: true, outline: true, tagged: true });
  if (shotDir) writeFileSync(`${shotDir}/222-print.pdf`, pdf);
  const outline = readPdfOutline(pdf);
  expect(outline.pageHeight).toBeCloseTo(297 * mm, 0);
  expect(outline.hasLinks).toBe(false);
  expect(pdf.includes("example.test")).toBe(false);
  const titles = outline.headings.map(heading => heading.title);
  for (const absent of ["학원에 문의", "다음 리포트 안내", "학습 리포트", "리포트 선택"]) expect(titles).not.toContain(absent);
  expect(titles).toContain("마무리 리포트");
  const printed = outline.headings.filter(heading => blockLabels.includes(heading.title) && heading.depth === 3);
  expect(printed.map(heading => heading.title)).toEqual(blockLabels);
  expect(outline.pageCount).toBeGreaterThan(1);
  expect(Math.max(...printed.map(heading => heading.page))).toBeGreaterThan(1);
  // Every block ends above the bottom margin of the page it starts on, so none is split across pages.
  printed.forEach((heading, i) => expect(heading.top - blocks[i].height * 0.75, heading.title).toBeGreaterThanOrEqual(bottomMargin - 1));
});
