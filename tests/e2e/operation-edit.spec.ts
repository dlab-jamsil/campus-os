import { expect, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

const initial = { id: 701, version: 1, category: "NOTICE", type: "INSTRUCTOR_HANDOFF", content: "다음 수업 전 확인해 주세요.", authorAccountId: 1, authorName: "캠퍼스 관리자", relatedStudentId: null, relatedStudentName: null, mentionedAccountIds: [], mentionedAccounts: [], confirmedAt: null, canEdit: true, canConfirm: false, occurredAt: "2026-08-21T01:00:00Z", createdAt: "2026-08-21T01:00:00Z" };

for (const width of [1280, 768, 390]) {
  test(`본문 수정·이력과 인접 버튼 배치 ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    let current = { ...initial }; let previous = current.content;
    await page.route("**/api/v1/operation-logs/701", async (route) => {
      const body = route.request().postDataJSON();
      expect(body).toEqual({ content: "  수정한 내용\n다음 수업 준비  ", expectedVersion: 1 });
      previous = current.content; current = { ...current, content: body.content, version: 2 };
      await route.fulfill({ json: current });
    });
    await page.route("**/api/v1/operation-logs/701/history?*", (route) => route.fulfill({ json: { items: current.version === 1 ? [] : [{ id: 1, beforeContent: previous, afterContent: current.content, beforeVersion: 1, afterVersion: 2, editorAccountId: 1, editorName: "캠퍼스 관리자", editedAt: "2026-08-21T02:00:00Z" }], page: 0, size: 20, totalElements: current.version === 1 ? 0 : 1, totalPages: 1 } }));
    await page.goto("/operations"); await loginAs(page, "관리자");
    await page.getByRole("button", { name: "수정 이력", exact: true }).click();
    await expect(page.getByText("수정 이력이 없습니다.")).toBeVisible();
    await page.getByRole("button", { name: "본문 수정", exact: true }).click();
    await page.getByLabel("본문 수정", { exact: true }).fill("  수정한 내용\n다음 수업 준비  ");
    const save = await page.getByRole("button", { name: "본문 저장" }).boundingBox();
    const cancel = await page.getByRole("button", { name: "취소", exact: true }).boundingBox();
    expect(Math.abs(save!.y - cancel!.y)).toBeLessThanOrEqual(1);
    expect(save!.height).toBeGreaterThanOrEqual(40);
    expect(save!.x + save!.width).toBeLessThan(cancel!.x);
    await page.getByRole("button", { name: "본문 저장" }).click();
    await expect(page.getByText("운영기록을 수정했습니다.")).toBeVisible();
    await expect(page.getByRole("region", { name: "수정 이력" }).getByText("수정 후", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "안내 닫기" }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `/tmp/505-final/operation-edit-${width}.png`, fullPage: true });
  });
}
for (const confirmed of [false, true]) {
  test(`충돌 시 초안 유지와 명시적 재시도 confirmed=${confirmed}`, async ({ page }) => {
    let calls = 0;
    await page.route("**/api/v1/operation-logs/701", async (route) => {
      calls++;
      const current = { ...initial, version: 2, content: "다른 사용자의 최신 본문", canEdit: !confirmed };
      if (calls === 1) return route.fulfill({ status: 409, json: { code: confirmed ? "OPERATION_LOG_CONFIRMED" : "OPERATION_LOG_VERSION_CONFLICT", message: "충돌", current } });
      expect(route.request().postDataJSON()).toEqual({ content: "작성 중인 내용", expectedVersion: 2 });
      return route.fulfill({ json: { ...current, version: 3, content: "작성 중인 내용" } });
    });
    await page.goto("/operations"); await loginAs(page, "관리자");
    await page.getByRole("button", { name: "본문 수정", exact: true }).click();
    await page.getByLabel("본문 수정", { exact: true }).fill("작성 중인 내용");
    await page.getByRole("button", { name: "본문 저장" }).click();
    await expect(page.getByLabel("본문 수정", { exact: true })).toHaveValue("작성 중인 내용");
    await expect(page.getByRole("button", { name: "본문 저장" })).toBeDisabled();
    await expect(page.getByRole("region", { name: "최신 운영기록" })).toContainText("다른 사용자의 최신 본문");
    expect(calls).toBe(1);
    if (!confirmed) {
      await page.getByRole("button", { name: "최신 내용 확인 후 수정 계속" }).click();
      await page.getByRole("button", { name: "본문 저장" }).click();
      await expect(page.getByText("운영기록을 수정했습니다.")).toBeVisible();
    } else {
      await page.getByRole("button", { name: "취소", exact: true }).click();
      await expect(page.getByRole("button", { name: "본문 수정", exact: true })).toHaveCount(0);
    }
  });
}

test("타 작성자 강사는 수정과 이력 버튼을 보지 않는다", async ({ page }) => {
  await page.goto("/operations"); await loginWithCredentials(page, "young");
  await expect(page.getByText(initial.content)).toBeVisible();
  await expect(page.getByRole("button", { name: "본문 수정", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "수정 이력", exact: true })).toHaveCount(0);
});

test("수정 실패는 초안을 보존하고 이력 조회 오류는 다시 불러온다", async ({ page }) => {
  await page.route("**/api/v1/operation-logs/701", route => route.fulfill({ status: 403, json: {} }));
  await page.route("**/api/v1/operation-logs/701/history?*", route => route.fulfill({ status: 500, json: {} }));
  await page.goto("/operations"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "본문 수정", exact: true }).click();
  await page.getByLabel("본문 수정", { exact: true }).fill("실패해도 보존할 내용");
  await page.getByRole("button", { name: "본문 저장" }).click();
  await expect(page.getByLabel("본문 수정", { exact: true })).toHaveValue("실패해도 보존할 내용");
  await expect(page.getByText("운영기록을 수정했습니다.")).toHaveCount(0);
  await page.getByRole("button", { name: "수정 이력", exact: true }).click();
  await expect(page.getByText("수정 이력을 불러오지 못했습니다.")).toBeVisible();
  await page.route("**/api/v1/operation-logs/701/history?*", route => route.fulfill({ json: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } }));
  await page.getByRole("button", { name: "이력 다시 불러오기" }).click();
  await expect(page.getByText("수정 이력이 없습니다.")).toBeVisible();
});
