import type { Page } from "@playwright/test";
import { expect, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";
import { installProductionShapedMessages } from "./support/messages-production-shapes";

const lessonsModule = /\/(?:src\/pages\/lessons\/LessonsPage\.tsx|assets\/LessonsPage-[^/]+\.js)(?:\?|$)/;
const renderFailure = 'export function LessonsPage() { throw new TypeError("Cannot read properties of undefined (reading \'status\') token=abcdefghijklmnopqrstuvwxyz123456\\n    at Row (Row.tsx:1:1)"); }';

async function openFailingPage(page: Page) {
  await page.route(lessonsModule, route => route.fulfill({ status: 200, contentType: "application/javascript", body: renderFailure }));
  await page.goto("/lessons?student=secret#private");
  await loginWithCredentials(page, "admin");
  await expect(page.getByRole("heading", { name: "화면을 표시하지 못했어요" })).toBeVisible();
}

function expectSafeReport(report: string) {
  const lines = report.split("\n");
  expect(lines[0]).toBe("오류: TypeError");
  expect(lines[1]).toBe("메시지: Cannot read properties of undefined (reading 'status') token=(비공개)");
  expect(lines[2]).toBe("화면: /lessons");
  expect(lines[3]).toMatch(/^시각: \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  for (const hidden of ["secret", "private", "abcdefghijklmnopqrstuvwxyz", "Row.tsx"]) expect(report).not.toContain(hidden);
}

test("화면 오류의 오류 정보 복사는 경로와 메시지 첫 줄만 클립보드에 담는다", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openFailingPage(page);
  await page.getByRole("button", { name: "오류 정보 복사", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "오류 정보를 복사했어요." })).toBeVisible();
  expectSafeReport(await page.evaluate(() => navigator.clipboard.readText()));
  await expect(page.getByLabel("오류 정보", { exact: true })).toHaveCount(0);
});

test("클립보드를 쓸 수 없으면 선택 가능한 오류 정보를 보여 준다", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new DOMException("Denied", "NotAllowedError")) } });
  });
  await openFailingPage(page);
  await page.getByRole("button", { name: "오류 정보 복사", exact: true }).click();
  await expect(page.getByText("자동으로 복사하지 못했어요. 아래 내용을 선택해 복사해 주세요.")).toBeVisible();
  const report = page.getByLabel("오류 정보", { exact: true });
  await expect(report).toHaveAttribute("readonly", "");
  expectSafeReport(await report.inputValue());
  expect(await report.evaluate((element: HTMLTextAreaElement) => element.value.slice(element.selectionStart, element.selectionEnd))).toBe(await report.inputValue());
});

test("문자 화면 상단 오류 안내도 응답 위치와 기대 형식을 복사한다", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await installProductionShapedMessages(page);
  // A templates response that is not a list still fails the contract; the banner must say where.
  await page.route(url => url.pathname === "/api/v1/messages/templates", route => route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [{ name: "샘플학생01" }] }) }));
  await page.goto("/messages?tab=history"); await loginAs(page, "관리자");
  const banner = page.getByRole("alert").filter({ hasText: "처리 결과를 확인하지 못했어요." });
  await expect(banner).toBeVisible();
  // 주소의 탭이 복원되어도 오류 정보에는 query를 남기지 않는다.
  await expect(page.getByRole("tab", { name: /문자 기록/, selected: true })).toBeVisible();
  await banner.getByRole("button", { name: "오류 정보 복사", exact: true }).click();
  await expect(banner.getByRole("status")).toHaveText("오류 정보를 복사했어요. 관리자에게 붙여 넣어 전달해 주세요.");
  const report = await page.evaluate(() => navigator.clipboard.readText());
  expect(report).toContain("오류: WireContractError\n메시지: 처리 결과를 확인하지 못했어요. 잠시 후 다시 확인해 주세요.\n응답 위치: response\n기대 형식: array\n화면: /messages\n");
  expect(report).not.toContain("샘플학생01");
  expect(report).not.toContain("tab=history");
});

test("390px 상단 오류 안내의 직접 복사 영역은 화면 폭 안에 머문다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }); });
  await installProductionShapedMessages(page);
  await page.route(url => url.pathname === "/api/v1/messages/templates", route => route.fulfill({ contentType: "application/json", body: "{}" }));
  await page.goto("/messages"); await loginAs(page, "관리자");
  const banner = page.getByRole("alert").filter({ hasText: "처리 결과를 확인하지 못했어요." });
  await banner.getByRole("button", { name: "오류 정보 복사", exact: true }).click();
  const report = banner.getByLabel("오류 정보", { exact: true });
  await expect(report).toBeVisible();
  const [bannerBox, reportBox, buttonBox] = await Promise.all([banner.boundingBox(), report.boundingBox(), banner.getByRole("button", { name: "오류 정보 복사" }).boundingBox()]);
  expect(bannerBox!.x).toBeGreaterThanOrEqual(0);
  expect(bannerBox!.x + bannerBox!.width).toBeLessThanOrEqual(390);
  expect(reportBox!.x).toBeGreaterThanOrEqual(bannerBox!.x);
  expect(reportBox!.x + reportBox!.width).toBeLessThanOrEqual(bannerBox!.x + bannerBox!.width);
  expect(buttonBox!.y + buttonBox!.height).toBeLessThanOrEqual(reportBox!.y);
  expect(buttonBox!.height).toBeGreaterThanOrEqual(40);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
