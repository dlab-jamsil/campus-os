import { test, expect, loginWithCredentials } from "./support/core-flow-fixture";
import type { Page } from "@playwright/test";

async function installLinks(page: Page) {
  const state = { action: "SEND_PENDING", sendStatus: 202, conflict: false, link: null as null | { id: number; studentId: number; guardianRelationId: number; status: string; expiresAt: string; failedAttempts: number; lastVerifiedAt: string | null; version: number } };
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  await page.route("**/api/v1/parent-links**", async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (req.method() === "GET") return route.fulfill({ json: path.endsWith("/history") ? [{ id: 1, actorAccountId: 1, action: state.action, occurredAt: "2026-12-01T00:00:00Z" }] : { items: [{ studentId: 4, studentName: "샘플학생01", link: state.link }], page: 0, size: 20, total: 1 } });
    expect(req.headers().authorization).toMatch(/^Bearer /);
    expect(req.headers()["x-parent-session"]).toBeUndefined();
    const body = req.postDataJSON(); writes.push({ path, body });
    if (state.conflict) { state.conflict = false; return route.fulfill({ status: 409, json: {} }); }
    if (path.endsWith("/students/4/send")) {
      if (state.sendStatus !== 202) return route.fulfill({ status: state.sendStatus, headers: { "Retry-After": "125" }, json: {} });
      state.link = { id: 10, studentId: 4, guardianRelationId: body.guardianRelationId, status: "ACTIVE", expiresAt: body.expiresAt, failedAttempts: 0, lastVerifiedAt: null, version: 0 };
      return route.fulfill({ status: 202, json: { linkId: 10, deliveryId: 20, status: "PENDING" } });
    }
    expect(body).toEqual({ version: state.link!.version });
    state.link = { ...state.link!, status: path.endsWith("/revoke") ? "REVOKED" : "ACTIVE", version: state.link!.version + 1 };
    return route.fulfill({ json: state.link });
  });
  return { state, writes };
}
async function openLinks(page: Page) {
  await page.goto("/students?student=4&view=profile"); await loginWithCredentials(page, "admin");
  await page.goto("/students?student=4&view=profile");
  await page.getByRole("button", { name: "보호자 링크 관리" }).click();
}
for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 관리자는 영향 확인 후 알림톡을 보내고 원문을 노출하지 않는다`, async ({ page }) => {
    await page.setViewportSize(viewport); const { writes, state } = await installLinks(page); await openLinks(page);
    const dialog = page.getByRole("dialog", { name: "샘플학생01 보호자 링크" });
    await expect(dialog).toBeVisible();
    const detail = await dialog.boundingBox();
    expect(detail!.x + detail!.width).toBeLessThanOrEqual(viewport.width);
    if (viewport.width === 390) await expect(dialog.getByText("샘플학생01 보호자 링크", { exact: true })).toBeInViewport();
    await dialog.getByRole("combobox", { name: "보호자", exact: true }).selectOption("31");
    await dialog.getByLabel("만료 시각 (이 기기의 시간대)").fill(new Date(Date.now() + 864000000).toISOString().slice(0, 16));
    await dialog.getByRole("button", { name: "발송 정보 확인" }).click();
    expect(writes).toHaveLength(0);
    await expect(dialog.getByRole("button", { name: "돌아가기" })).toBeFocused();
    await expect(dialog).toContainText("번호 끝 5678");
    await expect(dialog).not.toContainText("010-0000-5678");
    await dialog.getByRole("button", { name: "알림톡 보내기", exact: true }).click();
    await expect(dialog.getByRole("status").filter({ hasText: "알림톡 요청을 접수했습니다" })).toBeFocused();
    expect(writes[0].body.idempotencyKey).toBeTruthy();
    expect(writes[0].body).toMatchObject({ guardianRelationId: 31 });
    expect(Number.isFinite(Date.parse(String(writes[0].body.expiresAt)))).toBe(true);
    await expect(dialog.getByRole("button", { name: "닫기", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await page.getByRole("button", { name: "보호자 링크 관리" }).click();
    await expect(dialog.getByLabel("발급한 링크")).toHaveCount(0);
    await expect(dialog.getByRole("status").filter({ hasText: "발송 대기 · 발송이 끝날 때까지 재발급할 수 없습니다." })).toBeVisible();
    if (process.env.PARENT_SHOTS) await page.screenshot({ path: process.env.PARENT_SHOTS + "/153-admin-" + viewport.width + ".png" });
    await dialog.getByRole("combobox").selectOption("31");
    const refresh = dialog.getByRole("button", { name: "발송 상태 새로고침" });
    const reissue = dialog.getByRole("button", { name: "재발급 전 확인" });
    await expect(reissue).toBeDisabled();
    state.action = "SEND_UNKNOWN";
    await refresh.click();
    await expect(dialog).toContainText("결과가 확인될 때까지");
    await expect(reissue).toBeDisabled();
    state.action = "RESEND_SUPPRESSED";
    await refresh.click();
    await expect(dialog).toContainText("인증번호 재발송 제한");
    state.action = "SEND_FAILED";
    await refresh.click();
    await expect(reissue).toBeEnabled();
    await dialog.getByRole("button", { name: "링크 폐기", exact: true }).click();
    await expect(dialog).toContainText("학생의 기록은 삭제되지 않습니다"); expect(writes).toHaveLength(1);
    await dialog.getByRole("button", { name: "폐기", exact: true }).click();
    await expect(dialog.getByRole("status").filter({ hasText: "폐기했습니다" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "닫기", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("폐기", { exact: true })).toBeVisible();
    if (viewport.width === 390) {
      await expect(page.getByRole("button", { name: "보호자 링크 관리" })).toBeFocused();
      await expect(page.getByRole("button", { name: "보호자 링크 관리" })).toBeInViewport();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain("q".repeat(43));
  });
}
test("잠금 복구는 version 충돌을 숨기지 않고 최신 상태에서 다시 확인한다", async ({ page }) => {
  const { state, writes } = await installLinks(page);
  state.link = { id: 10, studentId: 4, guardianRelationId: 31, status: "LOCKED", expiresAt: "2030-12-31T09:00:00Z", failedAttempts: 5, lastVerifiedAt: "2026-12-01T03:00:00Z", version: 2 };
  state.conflict = true; await openLinks(page);
  await expect(page.getByRole("dialog", { name: "샘플학생01 보호자 링크", exact: true })).toContainText("최근 입장 확인 2026. 12. 1.");
  await expect(page.getByRole("dialog", { name: "샘플학생01 보호자 링크", exact: true })).toContainText("인증 실패 5회");
  const dialog = page.getByRole("dialog", { name: "샘플학생01 보호자 링크", exact: true });
  await dialog.getByRole("button", { name: "잠금 복구", exact: true }).click();
  await dialog.getByRole("button", { name: "잠금 복구", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("최신 목록을 다시 확인");
  await dialog.getByRole("button", { name: "잠금 복구", exact: true }).click();
  await dialog.getByRole("button", { name: "잠금 복구", exact: true }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "잠금을 복구했습니다" })).toBeVisible(); expect(writes).toHaveLength(2);
});
test("강사는 관리자 링크 직접 URL과 발급 API UI에 접근하지 못한다", async ({ page }) => {
  const { writes } = await installLinks(page);
  await page.goto("/"); await loginWithCredentials(page, "teacher");
  await page.goto("/accounts?role=parent"); await expect(page).not.toHaveURL(/\/accounts/);
  await expect(page.getByRole("button", { name: "보호자 링크 관리" })).toHaveCount(0); expect(writes).toHaveLength(0);
});

test("390px 보호자 링크 창을 닫으면 학생 프로필의 관리 버튼으로 돌아간다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await installLinks(page);
  await page.route("**/api/v1/parent-links?*", route => route.fulfill({ json: {
    items: Array.from({ length: 20 }, (_, i) => ({ studentId: i + 4, studentName: i === 0 ? "샘플학생01" : `다른학생${i}`, link: null })), page: 0, size: 20, total: 20,
  } }));
  await openLinks(page);
  const detail = page.getByRole("dialog", { name: "샘플학생01 보호자 링크", exact: true });
  await expect(detail.getByText("샘플학생01 보호자 링크", { exact: true })).toBeInViewport();
  await detail.getByRole("button", { name: "닫기", exact: true }).click();
  const opener = page.getByRole("button", { name: "보호자 링크 관리" });
  await expect(opener).toBeFocused();
  await expect(opener).toBeInViewport();
});

test("계정 관리의 이전 링크 주소에서도 학생 계정 목록만 열린다", async ({ page }) => {
  await installLinks(page);
  await page.goto("/accounts");
  await loginWithCredentials(page, "admin");
  await page.goto("/accounts?role=parent");
  const roles = page.getByRole("navigation", { name: "계정 역할 필터" });
  await expect(roles.getByRole("button", { name: "학생" })).toHaveAttribute("aria-current", "page");
  await expect(roles.getByRole("button")).toHaveCount(3);
  await expect(page.getByText("학부모 링크")).toHaveCount(0);
});

test("관리자 발송 권한과 요청 제한을 구분하고 발송 성공으로 표시하지 않는다", async ({ page }) => {
  const { state } = await installLinks(page);
  await openLinks(page);
  const dialog = page.getByRole("dialog", { name: "샘플학생01 보호자 링크" });
  await dialog.getByRole("combobox").selectOption("31");
  await dialog.getByLabel("만료 시각 (이 기기의 시간대)").fill(new Date(Date.now() + 864000000).toISOString().slice(0, 16));
  for (const [status, message] of [[403, "관리자만 발송"], [429, "125초 후"]] as const) {
    state.sendStatus = status;
    await dialog.getByRole("button", { name: "발송 정보 확인" }).click();
    await dialog.getByRole("button", { name: "알림톡 보내기" }).click();
    await expect(dialog.getByRole("alert")).toContainText(message);
    await expect(dialog.getByRole("alert")).toBeFocused();
    await expect(dialog).not.toContainText("접수했습니다");
  }
});

test("보호자가 없으면 등록 방법을 안내하고 발송을 막는다", async ({ page }) => {
  const { writes } = await installLinks(page);
  await page.route("**/api/v1/students/4", route => route.fulfill({ json: {
    studentId: 4, name: "샘플학생01", birthDate: null, schoolName: null, grade: "초5", phone: null,
    email: null, address: null, memo: null, status: "ACTIVE", guardians: [], activeEnrollments: [],
    progressSummaries: [], tabCounts: { attendance: 0, feedback: 0 },
  } }));
  await openLinks(page);
  await expect(page.getByText("학생 관리에서 보호자 관계를 먼저 등록해 주세요.")).toBeVisible();
  await expect(page.getByRole("button", { name: "발송 정보 확인" })).toBeDisabled();
  expect(writes).toHaveLength(0);
});
