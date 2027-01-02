import type { Locator, Page } from "@playwright/test";
import { expect, expectDialogFitsViewport, loginAs, test } from "./support/core-flow-fixture";

// Use the shared domain API fixtures, not production data. Opening and cancelling
// these forms must never issue a domain mutation.
const pages = [
  { path: "/dashboard", title: "대시보드", dialogs: ["공지 등록"] },
  { path: "/schedule", title: "학기별 시간표", dialogs: ["수업 추가", "학기 관리"] },
  { path: "/attendance", title: "출결 및 보강" },
  { path: "/operations", title: "운영기록" },
  { path: "/students", title: "학생 관리", dialogs: ["학생 등록"] },
  { path: "/payments", title: "결제 관리" },
  { path: "/counseling", title: "상담 관리", dialogs: ["새 상담 등록"] },
  { path: "/lessons", title: "교안/자료", dialogs: ["교안 만들기", "외부 교안 등록"] },
  { path: "/curriculum?view=catalog", title: "커리큘럼", dialogs: ["과정 추가"] },
  { path: "/certifications", title: "자격증·대회", dialogs: ["자격증 추가"] },
  { path: "/testing", title: "진단 테스트" },
  { path: "/typing", title: "타자 연습" },
  { path: "/contests", title: "자격증·대회" },
  { path: "/messages", title: "문자 발송" },
  { path: "/instructors", title: "강사 관리", dialogs: ["강사 추가"] },
  { path: "/accounts", title: "계정 관리" },
  { path: "/settings", title: "설정" },
] as const;

async function expectReachable(page: Page, control: Locator) {
  await expect(control).toBeVisible();
  await control.scrollIntoViewIfNeeded();
  // Allow subpixel rounding at scroll edges (Chromium reports 0.993–0.997).
  await expect(control).toBeInViewport({ ratio: 0.99 });
  const box = await control.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThan(0);
  expect(box!.height).toBeGreaterThan(0);
  expect(box!.x).toBeGreaterThanOrEqual(-1);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  expect(box!.y).toBeGreaterThanOrEqual(-1);
  expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1);
}

async function expectDocumentFits(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), {
    message: "The page must contain wide tables in their own scroller",
  }).toBeLessThanOrEqual(1);
}

async function installSettingsReadFixture(page: Page) {
  await page.route("**/api/v1/campus/settings", route => route.fulfill({ json: {
    settingId: 11, name: "예시 학원", timezone: "Asia/Seoul",
    semesterDefaults: { defaultWeeks: null, configured: false, suggestedDefaultWeeks: 11 },
    sms: { senderNumberMasked: null, senderConfigured: false, providerConfigured: false, ready: false },
    notifications: { absence: { enabled: true, timing: "AFTER_CLASS" }, makeup: { enabled: true, timing: "ONE_DAY_BEFORE" }, feedback: { enabled: false, timing: "DISABLED" } },
    version: 0, lastChange: null,
  } }));
  await page.route("**/api/v1/campus/settings/audits**", route => route.fulfill({ json: [] }));
}

for (const viewport of [{ width: 768, height: 1024 }, { width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test.describe(`${viewport.width}×${viewport.height} page layout audit`, () => {
    test.use({ viewport });
    for (const entry of pages) {
      test(`관리자 ${entry.path}: 조회 및 주요 창 취소`, async ({ page }) => {
        const errors: string[] = [];
        const writes: string[] = [];
        page.on("pageerror", error => errors.push(error.message));
        page.on("request", request => {
          const path = new URL(request.url()).pathname;
          if (path.startsWith("/api/v1/") && !path.includes("/auth/") && !["GET", "HEAD", "OPTIONS"].includes(request.method())) writes.push(`${request.method()} ${path}`);
        });
        if (entry.path === "/settings") await installSettingsReadFixture(page);
        if (entry.path === "/accounts") await page.route("**/api/v1/accounts/students?*", route => route.fulfill({ json: {
          items: [{ accountId: 101, studentId: 201, studentName: "샘플학생01", grade: "초5", loginId: "sample-student", status: "ACTIVE", lastLoginAt: "2026-08-20T01:20:00Z", instructorName: "Young", version: 3 }],
          page: 0, size: 20, totalElements: 1, totalPages: 1,
        } }));
        await page.goto(entry.path);
        await loginAs(page, "관리자");
        await expect(page).toHaveURL(url => `${url.pathname}${url.search}` === entry.path);
        await expect(page.getByRole("heading", { level: 1, name: entry.title, exact: true })).toBeVisible();
        await page.waitForLoadState("networkidle");
        await expectDocumentFits(page);
        await expect(page.getByRole("alert")).toHaveCount(0);

        if (entry.path === "/students") {
          await page.getByRole("button", { name: "목록", exact: true }).click();
          const enrolled = page.getByRole("row").filter({ hasText: "Python C1" }).first();
          await expect(enrolled).toContainText("학기 정보 확인 필요");
          await expect(enrolled).not.toContainText("수강 없음");
        }
        if (entry.path === "/curriculum?view=catalog") {
          const cells = page.getByRole("cell").filter({ has: page.getByRole("button", { name: / 더보기( 닫기)?$/ }) });
          await expect(cells.first()).toBeVisible();
          for (const cell of await cells.all()) {
            const buttons = cell.getByRole("button");
            await expect(buttons).toHaveCount(2);
            await buttons.last().click();
            await expect(cell.getByRole("button", { name: / 보관$/ })).toBeVisible();
            await expect(buttons).toHaveCount(3);
            const bounds = await cell.boundingBox();
            expect(await buttons.evaluateAll(nodes => new Set(nodes.map(node => node.getBoundingClientRect().top)).size)).toBe(1);
            for (const button of await buttons.all()) {
              const box = await button.boundingBox();
              expect(box!.x).toBeGreaterThanOrEqual(bounds!.x);
              expect(box!.x + box!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width + 1);
            }
          }
        }

        for (const label of "dialogs" in entry ? entry.dialogs : []) {
          if (viewport.width === 390 && entry.path === "/schedule" && label === "학기 관리") {
            await page.getByRole("button", { name: "학기·보기 설정" }).click();
            await expectDialogFitsViewport(page, page.getByRole("dialog", { name: "학기·보기 설정" }));
          }
          const opener = page.getByRole("button", { name: label, exact: true }).first();
          await expectReachable(page, opener);
          await opener.click();
          const dialog = page.getByRole("dialog");
          await expectDialogFitsViewport(page, dialog);
          const actions = dialog.getByRole("button");
          for (const action of await actions.all()) {
            if (await action.isVisible()) await expectReachable(page, action);
          }
          await dialog.getByRole("button", { name: "닫기", exact: true }).click();
          await expect(dialog).toHaveCount(0);
          await expectDocumentFits(page);
        }
        if (entry.path === "/testing") {
          await page.getByRole("button", { name: "테스트 만들기", exact: true }).click();
          await expect(page.getByRole("heading", { name: "새 진단 테스트", exact: true })).toBeVisible();
          await expectDocumentFits(page);
          const titleInput = page.getByLabel("테스트명", { exact: true });
          await titleInput.focus();
          expect(await titleInput.evaluate(element => element.matches(":focus-visible"))).toBe(true);
          const outline = await titleInput.evaluate(element => ({ style: getComputedStyle(element).outlineStyle, width: parseFloat(getComputedStyle(element).outlineWidth) }));
          expect(outline.style).not.toBe("none");
          expect(outline.width).toBeGreaterThanOrEqual(2);
          await expectReachable(page, page.getByRole("button", { name: "초안 저장", exact: true }));
          await page.getByRole("button", { name: "읽기로 돌아가기", exact: true }).click();
        }
        if (entry.path === "/contests") {
          await page.getByRole("button", { name: "새 대회", exact: true }).click();
          await expect(page.getByRole("heading", { name: "새 대회 작성 중", exact: true })).toBeVisible();
          await expectDocumentFits(page);
          await expectReachable(page, page.getByRole("button", { name: "초안 저장", exact: true }));
          await page.getByRole("button", { name: "취소", exact: true }).click();
        }
        expect(errors, "Uncaught browser errors").toEqual([]);
        expect(writes, "Opening/cancelling must not save domain data").toEqual([]);
      });
    }

    test("학생 /progress: 학습 단계 조회", async ({ page }) => {
      await page.goto("/progress");
      await loginAs(page, "샘플학생01");
      await expect(page).toHaveURL(/\/progress$/);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expectDocumentFits(page);
    });
  });
}

for (const width of [390, 930, 1280]) {
  test(`과정 ${width}px: 도구 모음과 긴 기본 로드맵명`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const name = "초등 고학년부터 고등학생까지 함께하는 파이썬 인공지능 데이터 분석 심화 프로젝트 과정";
    await page.route("**/api/v1/learning-paths/programs", route => route.fulfill({ json: [
      { id: 61, name, description: "긴 이름의 기본 로드맵", order: 0, version: 0, tracks: [] },
    ] }));
    await page.route("**/api/v1/learning-paths/programs/default", route => route.fulfill({ json: { programId: 61, version: 0 } }));
    await page.goto("/curriculum?view=catalog");
    await loginAs(page, "관리자");
    await page.waitForLoadState("networkidle");
    const controls = [page.getByLabel("과정 검색", { exact: true }), page.getByLabel("과정 분류", { exact: true }), page.getByLabel("과정 상태", { exact: true }), page.getByRole("button", { name: "과정 추가", exact: true })];
    for (const control of controls) await expectReachable(page, control);
    const boxes = await Promise.all(controls.map(control => control.boundingBox()));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!; const b = boxes[j]!;
      expect(a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1 || a.y + a.height <= b.y + 1 || b.y + b.height <= a.y + 1, "Toolbar controls must not overlap").toBe(true);
    }
    await page.getByRole("tab", { name: "로드맵 편집", exact: true }).click();
    const select = page.getByLabel("캠퍼스 기본 로드맵", { exact: true });
    await expect(select).toHaveValue("61");
    await expect(select.getByRole("option", { name, exact: true })).toHaveCount(1);
    await expectReachable(page, select);
    await expectReachable(page, page.getByRole("button", { name: "기본 로드맵 저장", exact: true }));
    await expectDocumentFits(page);
  });
}
