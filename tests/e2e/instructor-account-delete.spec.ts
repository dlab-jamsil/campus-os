import type { Page } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";

const young = { id: 2, campusId: 1, loginId: "young", displayName: "Young", role: "INSTRUCTOR", status: "ACTIVE", capabilities: ["ATTENDANCE_MANAGE"], studentId: null, active: true, locked: false, temporaryPassword: false, version: 0 };
const target = { id: 31, campusId: 1, loginId: "leaving.teacher", displayName: "퇴사 강사", role: "INSTRUCTOR", status: "ACTIVE", capabilities: [], studentId: null, active: true, locked: false, temporaryPassword: false, version: 4 };

async function deletionApi(page: Page, failure = 0) {
  let deleted = false; const calls: unknown[] = [];
  await page.route("**/api/v1/accounts/instructors", async (route, request) => {
    if (request.method() !== "GET") return route.fallback();
    return route.fulfill({ json: deleted ? [young] : [young, target] });
  });
  await page.route("**/api/v1/accounts/31", route => {
    calls.push(route.request().postDataJSON());
    if (failure && calls.length === 1) return route.fulfill({ status: failure, json: { code: "ACCOUNT_VERSION_CONFLICT" } });
    deleted = true; return route.fulfill({ status: 204, body: "" });
  });
  return { calls: () => calls };
}

test("강사 상세에서 확인 후 계정을 삭제하면 목록에서 사라진다", async ({ page }) => {
  const api = await deletionApi(page);
  await page.goto("/instructors");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: /퇴사 강사.*leaving\.teacher/ }).click();
  const panel = page.getByRole("article", { name: "강사 계정 삭제" });
  await panel.getByRole("button", { name: "계정 삭제", exact: true }).click();
  const confirmation = page.getByRole("dialog", { name: "계정을 삭제할까요?" });
  await expect(confirmation).toContainText("leaving.teacher");
  await expect(confirmation).toContainText("기존 수업 배정과 작성 기록은 남습니다");
  await confirmation.getByRole("button", { name: "취소" }).click();
  expect(api.calls()).toEqual([]);
  await panel.getByRole("button", { name: "계정 삭제", exact: true }).click();
  await confirmation.getByRole("button", { name: "계정 삭제", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText(/퇴사 강사 계정을 삭제했습니다/)).toBeVisible();
  await expect(page.getByRole("button", { name: /퇴사 강사.*leaving\.teacher/ })).toHaveCount(0);
  await expect(page.getByRole("article", { name: "강사 목록" }).getByRole("button", { name: /Young.*young/ })).toBeVisible();
  expect(api.calls()).toEqual([{ version: 4 }]);
});

test("강사 계정 삭제가 충돌하면 창 안에서 안내하고 다시 시도할 수 있다", async ({ page }) => {
  const api = await deletionApi(page, 409);
  await page.goto("/instructors");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: /퇴사 강사.*leaving\.teacher/ }).click();
  await page.getByRole("article", { name: "강사 계정 삭제" }).getByRole("button", { name: "계정 삭제", exact: true }).click();
  const confirmation = page.getByRole("dialog", { name: "계정을 삭제할까요?" });
  await confirmation.getByRole("button", { name: "계정 삭제", exact: true }).click();
  await expect(confirmation.getByRole("alert")).toContainText("계정 상태가 변경되었거나");
  await confirmation.getByRole("button", { name: "계정 삭제", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(api.calls()).toHaveLength(2);
});
