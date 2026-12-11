import { expect, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";
import type { Page } from "@playwright/test";

async function workflowMock(page: Page, options: { conflict?: boolean; scheduleSkipped?: boolean; mismatch?: boolean } = {}) {
  let version = 7;
  let feedbackVersion = options.mismatch ? 2 : 1;
  let reason: string | null = null;
  let reviewed = false;
  let conflict = options.conflict;
  const mutations: { method: string; version: number; reason?: string }[] = [];
  const workflow = () => ({ version, skipReason: reason, skippedBy: reason ? 1 : null, skippedAt: reason ? "2026-12-05T01:00:00Z" : null, reviewStatus: reviewed ? "REVIEWED" : "NOT_REVIEWED", reviewedBy: reviewed ? 1 : null, reviewedAt: reviewed ? "2026-12-05T01:00:00Z" : null, reviewedVersion: reviewed ? 1 : null, feedbackVersion });
  await page.route("**/api/v1/feedback/targets?*", route => route.fulfill({ json: { items: [{ enrollmentId: 51, enrollmentStatus: "ENROLLED", student: { id: 4, name: "샘플학생01" }, semester: { id: 101, name: "2026 가을학기", startDate: "2026-08-01", endDate: "2026-10-31", status: "CURRENT" }, course: { id: 71, name: "Python C1" }, instructor: { id: 2, name: "Young" }, phases: [{ phase: "BEGINNING", feedbackId: 501, version: feedbackVersion, status: reason || options.scheduleSkipped ? "SKIPPED" : "DRAFT" }, { phase: "MIDDLE", feedbackId: null, version: null, status: "REQUIRED" }, { phase: "ENDING", feedbackId: null, version: null, status: "REQUIRED" }] }], page: 0, size: 100, totalElements: 1, totalPages: 1 } }));
  await page.route("**/api/v1/feedback/enrollments/51/phases/BEGINNING/*?*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith("/draft")) { feedbackVersion++; version++; reviewed = false; return route.fallback(); }
    if (url.pathname.endsWith("/workflow")) return route.fulfill({ json: workflow() });
    const body = request.method() === "DELETE" ? { expectedVersion: Number(url.searchParams.get("expectedVersion")) } : request.postDataJSON();
    mutations.push({ method: request.method(), version: body.expectedVersion, reason: body.reason });
    if (conflict) { conflict = false; version++; return route.fulfill({ status: 409, json: { code: "FEEDBACK_WORKFLOW_VERSION_CONFLICT", message: "changed" } }); }
    expect(body.expectedVersion).toBe(version);
    version++;
    if (url.pathname.endsWith("/review")) reviewed = true;
    else { reason = request.method() === "DELETE" ? null : body.reason; }
    return route.fulfill({ json: workflow() });
  });
  return { mutations, setSkipped: () => { reason = "기존 제외"; } };
}

for (const width of [1280, 768, 390]) test(`${width}px 제외·복원·검토는 독립된 상태 버전의 HTTP 계약을 사용한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
  const mock = await workflowMock(page);
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const section = page.getByRole("region", { name: "제외와 검토" });
  await section.getByRole("button", { name: "검토 완료", exact: true }).click();
  await expect(section).toContainText("검토 완료 2026. 12. 5. 오전 10:00:00");
  await expect(section).not.toContainText("계정");
  await section.getByRole("button", { name: "피드백 제외", exact: true }).click();
  await page.getByLabel("제외 사유", { exact: true }).fill("  보호자 요청으로 이번 단계 제외  ");
  const save = section.getByRole("button", { name: "제외 저장" });
  const cancel = section.getByRole("button", { name: "제외 취소" });
  const [a, b] = await Promise.all([save.boundingBox(), cancel.boundingBox()]);
  expect(a!.height).toBeGreaterThanOrEqual(40); expect(a!.y).toBe(b!.y); expect(a!.x + a!.width).toBeLessThanOrEqual(b!.x);
  await save.click();
  await expect(section).toContainText("제외 사유: 보호자 요청으로 이번 단계 제외");
  await expect(section).not.toContainText("계정");
  await expect(page.getByRole("button", { name: "피드백 편집" })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `/tmp/532-final/feedback-workflow-${width}.png`, fullPage: true });
  await section.getByRole("button", { name: "제외 복원" }).click();
  await expect(page.getByRole("button", { name: "피드백 편집" })).toBeVisible();
  await expect(section).toContainText("검토 완료 2026. 12. 5. 오전 10:00:00");
  await expect(section).not.toContainText("계정");
  expect(mock.mutations).toEqual([{ method: "POST", version: 7, reason: undefined }, { method: "PUT", version: 8, reason: "보호자 요청으로 이번 단계 제외" }, { method: "DELETE", version: 9, reason: undefined }]);
});

test("충돌은 입력 사유를 보존하고 최신 상태 확인 후에만 재시도한다", async ({ page }) => {
  const mock = await workflowMock(page, { conflict: true });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "피드백 제외", exact: true }).click();
  await page.getByLabel("제외 사유", { exact: true }).fill("보존할 사유");
  await page.getByRole("button", { name: "제외 저장" }).click();
  await expect(page.getByRole("alert")).toContainText("최신 상태와 본문");
  await expect(page.getByLabel("제외 사유", { exact: true })).toHaveValue("보존할 사유");
  await expect(page.getByRole("button", { name: "제외 저장" })).toBeDisabled();
  await page.getByRole("button", { name: "최신 상태 확인" }).click();
  await page.getByRole("button", { name: "제외 저장" }).click();
  await expect(page.getByRole("button", { name: "제외 복원" })).toBeVisible();
  expect(mock.mutations.map(item => item.version)).toEqual([7, 8]);
});

test("담당 강사는 제외할 수 있지만 관리자 검토는 보이지 않는다", async ({ page }) => {
  await workflowMock(page);
  await page.goto("/feedback"); await loginWithCredentials(page, "young");
  await expect(page.getByRole("button", { name: "피드백 제외", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "검토 완료", exact: true })).toHaveCount(0);
});

test("본문 버전이 일치하지 않으면 검토할 수 없다", async ({ page }) => {
  await workflowMock(page, { mismatch: true });
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await expect(page.getByRole("button", { name: "검토 완료", exact: true })).toBeDisabled();
  await expect(page.getByText("본문이 변경되었습니다. 상태를 다시 불러온 뒤 검토해 주세요.")).toBeVisible();
});

test("수동 제외 복원 후 일정 비대상 상태는 유지한다", async ({ page }) => {
  const mock = await workflowMock(page, { scheduleSkipped: true }); mock.setSkipped();
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "제외 복원" }).click();
  await expect(page.getByText("일정·수강 조건에 따라 작성 대상에서 제외된 단계입니다.")).toBeVisible();
  await expect(page.getByRole("button", { name: "제외 복원" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "피드백 편집" })).toHaveCount(0);
});

test("상태 읽기 실패는 재시도 전 변경 버튼을 표시하지 않는다", async ({ page }) => {
  await workflowMock(page);
  await page.route("**/BEGINNING/workflow?*", route => route.fulfill({ status: 500, json: {} }));
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await expect(page.getByRole("alert")).toContainText("피드백 상태를 불러오지 못했습니다");
  await expect(page.getByRole("button", { name: "피드백 제외", exact: true })).toHaveCount(0);
  await page.unroute("**/BEGINNING/workflow?*");
  await page.getByRole("button", { name: "상태 다시 불러오기" }).click();
  await expect(page.getByRole("button", { name: "피드백 제외", exact: true })).toBeVisible();
});

 test("검토된 초안의 본문 저장은 검토를 해제하고 최신 버전으로 다시 검토한다", async ({ page }) => {
  const mock = await workflowMock(page);
  await page.goto("/feedback"); await loginAs(page, "관리자");
  const section = page.getByRole("region", { name: "제외와 검토" });
  await section.getByRole("button", { name: "검토 완료", exact: true }).click();
  await expect(section).toContainText("검토 완료 2026. 12. 5. 오전 10:00:00");
  await expect(section).not.toContainText("계정");
  await page.getByRole("button", { name: "피드백 편집" }).click();
  await expect(section.getByRole("button", { name: "피드백 제외", exact: true })).toBeDisabled();
  await page.getByLabel("피드백 내용", { exact: true }).fill("검토 이후 수정한 본문");
  await page.getByRole("button", { name: "임시저장", exact: true }).click();
  await expect(section).toContainText("검토 전");
  await section.getByRole("button", { name: "검토 완료", exact: true }).click();
  await expect(section).toContainText("검토 완료 2026. 12. 5. 오전 10:00:00");
  await expect(section).not.toContainText("계정");
  expect(mock.mutations.map(item => item.version)).toEqual([7, 9]);
});

for (const status of [403, 409]) test(`제외 거절 ${status}는 성공 상태를 만들지 않는다`, async ({ page }) => {
  await workflowMock(page);
  await page.route("**/BEGINNING/skip?*", route => route.fulfill({ status, json: { code: status === 409 ? "FEEDBACK_ALREADY_SHARED" : "FORBIDDEN", message: "거절" } }));
  await page.goto("/feedback"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "피드백 제외", exact: true }).click();
  await page.getByLabel("제외 사유", { exact: true }).fill("거절될 요청");
  await page.getByRole("button", { name: "제외 저장" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("button", { name: "제외 복원" })).toHaveCount(0);
  if (status === 409) {
    await expect(page.getByRole("alert")).toContainText("발송 중이거나 연락이 완료된 피드백은 제외할 수 없습니다.");
    await expect(page.getByRole("button", { name: "제외 저장" })).toBeDisabled();
  } else {
    await page.getByRole("button", { name: "상태 다시 불러오기" }).click();
    await expect(page.getByLabel("제외 사유", { exact: true })).toHaveValue("거절될 요청");
  }
});
