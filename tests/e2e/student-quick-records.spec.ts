import type { Locator, Page } from "@playwright/test";
import { expect, installAuthMock, loginWithCredentials, test } from "./support/core-flow-fixture";

async function selectStudent(dialog: Locator) {
  await dialog.getByRole("combobox", { name: "학생 검색" }).fill("샘플학생");
  await dialog.getByRole("option", { name: /샘플학생01/ }).click();
}

async function checkWidths(page: Page, dialog: Locator, name: string) {
  if (process.env.RECORD_UI) await page.getByText(/^(학생 자격증|접수 명단)을 저장했습니다\.$/).waitFor({ state: "hidden", timeout: 10000 });
  for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    if (process.env.RECORD_UI) await page.screenshot({ path: test.info().outputPath(name + width + ".png") });
  }
}

test("자격증 목록에서 신청을 기록하고 기존 메모를 유지한 채 취득으로 변경한다", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
  await page.unroute("**/api/v1/**"); await installAuthMock(page);
  await page.goto("/certifications"); await loginWithCredentials(page, "staff");
  const open = page.getByRole("row").filter({ hasText: "COS Pro 3급" }).getByRole("button", { name: "신청·취득 등록" });
  const dialog = page.getByRole("dialog", { name: "학생 신청·취득 등록" });
  const save = dialog.getByRole("button", { name: "기록 저장" });
  const start = page.getByRole("button", { name: "학생 신청·취득 등록" });
  for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await expect(start).toBeInViewport();
    const box = (await start.boundingBox())!;
    const add = (await page.getByRole("button", { name: "자격증 추가" }).boundingBox())!;
    expect(box.x + box.width).toBeLessThan(add.x);
    expect(add.x + add.width).toBeLessThanOrEqual(width);
    await expect(open).toBeVisible();
  }
  await start.click();
  await dialog.getByRole("combobox", { name: "자격증 선택" }).fill("COS Pro 3급");
  await dialog.getByRole("option", { name: /COS Pro 3급/ }).click();
  const search = dialog.getByRole("combobox", { name: "학생 검색" });
  await search.fill("샘플학생01");
  await expect(dialog.getByRole("option", { name: /샘플학생01/ })).toBeVisible();
  await search.press("Enter");
  await expect(dialog.getByRole("button", { name: "신청 완료" })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByLabel("내부 메모").fill("응시 확인");
  await save.click(); await expect(dialog).toHaveCount(0);
  await open.click(); await selectStudent(dialog);
  await expect(dialog.getByLabel("내부 메모")).toHaveValue("응시 확인");
  await dialog.getByRole("button", { name: /선택한 학생 .* 변경/ }).click();
  await expect(dialog.getByRole("combobox", { name: "학생 검색" })).toBeFocused();
  await expect(dialog.getByLabel("내부 메모")).toHaveCount(0);
  await expect(save).toBeDisabled();
  await selectStudent(dialog);
  await expect(dialog.getByLabel("목표일")).toHaveCount(0);
  await dialog.getByRole("button", { name: "준비 중" }).click();
  await expect(dialog.getByLabel("목표일")).toHaveValue("2026-12-19");
  await dialog.getByRole("button", { name: "취득" }).click();
  await expect(dialog.getByLabel("목표일")).toHaveCount(0);
  await expect(dialog.getByLabel("취득일 (필수)")).toHaveValue("2026-12-19");
  await dialog.getByLabel("취득일 (필수)").clear();
  await expect(save).toBeDisabled();
  await dialog.getByLabel("취득일 (필수)").fill("2026-08-23");
  await checkWidths(page, dialog, "cert");
  await save.click(); await expect(dialog).toHaveCount(0);
  await open.click(); await selectStudent(dialog);
  await expect(dialog.getByLabel("취득일 (필수)")).toHaveValue("2026-08-23");
});

test("본선 진출 저장 뒤 접수 연결만 재시도하고 같은 기록에 수상명을 저장한다", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
  await page.unroute("**/api/v1/**"); await installAuthMock(page);
  let rows: Record<string, unknown>[] = []; let attempts = 0;
  const results: string[] = [];
  page.on("request", request => {
    if (request.url().includes("/students/4/contest-records") && request.method() !== "GET") results.push(request.postDataJSON().result);
  });
  await page.route("**/api/v1/contests/1401/registrations", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: rows });
    if (++attempts === 1) return route.fulfill({ status: 422, json: { code: "REFERENCE_NOT_FOUND" } });
    const saved = { ...route.request().postDataJSON(), id: 3101, contestId: 1401, studentId: 4, studentName: "샘플학생01", grade: "초5", version: 0, result: "FINALIST", award: null };
    rows = [saved]; return route.fulfill({ status: 201, json: saved });
  });
  await page.goto("/contests"); await loginWithCredentials(page, "staff");
  const panel = page.getByRole("region", { name: /NYPC 참가 학생/ });
  const start = page.getByRole("button", { name: "학생 신청·수상 등록", exact: true });
  const shortcut = page.getByRole("navigation", { name: "대회 선택" }).getByRole("group", { name: /NYPC/ }).getByRole("button", { name: "신청·수상 등록" });
  for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await expect(start).toBeInViewport();
    await expect(shortcut).toBeVisible();
  }
  await start.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "대회 선택" }).fill("NYPC");
  await dialog.getByRole("option", { name: /NYPC/ }).click();
  await selectStudent(dialog);
  await dialog.getByRole("button", { name: "수상 등록", exact: true }).click();
  await expect(dialog.getByLabel("대회 결과")).toHaveValue("AWARDED");
  await expect(dialog.getByLabel("참가일 (필수)")).toHaveValue("2026-12-19");
  await dialog.getByRole("button", { name: /선택한 학생 .* 변경/ }).click();
  await expect(dialog.getByRole("combobox", { name: "학생 검색" })).toBeFocused();
  await expect(dialog.getByLabel("접수 상태")).toHaveValue("SUBMITTED");
  await expect(dialog.getByLabel("대회 결과")).toHaveCount(0);
  await selectStudent(dialog);
  await dialog.getByRole("button", { name: "새 결과 기록" }).click();
  await dialog.getByLabel("대회 결과").selectOption("FINALIST");
  await dialog.getByLabel("참가일 (필수)").fill("2026-08-22");
  await dialog.getByLabel("수상명").fill("예선 우수상");
  const save = dialog.getByRole("button", { name: "접수 및 결과 저장" });
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("결과는 저장됐지만");
  await dialog.getByRole("button", { name: "접수 저장" }).click();
  await expect(panel.getByRole("button", { name: "샘플학생01 접수 수정" })).toBeVisible();
  await shortcut.click();
  await selectStudent(dialog);
  await expect(page.getByRole("dialog", { name: "접수 수정" })).toBeVisible();
  await dialog.getByRole("button", { name: "새 결과 기록" }).click();
  await dialog.getByRole("button", { name: "결과 입력 취소" }).click();
  await dialog.getByRole("button", { name: "결과 수정" }).click();
  await expect(dialog.getByLabel("수상명")).toHaveValue("예선 우수상");
  await dialog.getByLabel("내부 메모").fill("본선 일정 확인");
  const update = page.waitForRequest(req => req.method() === "PUT" && req.url().includes("/students/4/contest-records/"));
  await save.click();
  expect((await update).postDataJSON()).toMatchObject({ result: "FINALIST", award: "예선 우수상" });
  await expect(dialog).toHaveCount(0);
  await panel.getByRole("button", { name: "샘플학생01 접수 수정" }).click();
  await dialog.getByRole("button", { name: "결과 수정" }).click();
  await dialog.getByLabel("대회 결과").selectOption("AWARDED");
  await dialog.getByLabel("수상명 (필수)").fill("");
  await expect(save).toBeDisabled();
  await dialog.getByLabel("수상명 (필수)").fill("장려상");
  await checkWidths(page, dialog, "contest");
  await save.click(); await expect(dialog).toHaveCount(0);
  expect(results).toEqual(["FINALIST", "FINALIST", "AWARDED"]);
});

for (const award of [false, true]) test(`대회 목록에서 ${award ? "수상과 접수를 함께" : "결과 없이 신청만"} 등록한다`, async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page);
  const submissions: unknown[] = [];
  await page.route("**/api/v1/contests/1401/registrations", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: [] });
    const body = route.request().postDataJSON();
    submissions.push(body);
    return route.fulfill({ status: 201, json: { ...body, id: 3101, contestId: 1401, studentName: "샘플학생01", version: 0 } });
  });
  await page.goto("/contests"); await loginWithCredentials(page, "staff");
  await page.getByRole("group", { name: /NYPC/ }).getByRole("button", { name: "신청·수상 등록" }).click();
  const dialog = page.getByRole("dialog");
  await selectStudent(dialog);
  if (award) {
    await dialog.getByRole("button", { name: "수상 등록", exact: true }).click();
    await dialog.getByLabel("수상명 (필수)").fill("최우수상");
    await checkWidths(page, dialog, "quick");
  }
  await dialog.getByRole("button", { name: award ? "접수 및 결과 저장" : "접수 저장" }).click();
  await expect(dialog).toHaveCount(0);
  expect(submissions).toEqual([{ studentId: 4, registrationStatus: "SUBMITTED", resultRecordId: award ? expect.any(Number) : null }]);
});
