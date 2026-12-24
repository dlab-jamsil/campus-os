import { expect, type Page } from "@playwright/test";

/** Without a published template the start panel offers the three-section editor. */
export async function openLegacyReport(page: Page) {
  await page.getByRole("button", { name: "양식으로 작성 시작", exact: true }).click();
  await page.getByRole("button", { name: "기존 세 칸 형식으로 작성", exact: true }).click();
  await expect(page.getByLabel("학습 (필수)", { exact: true })).toBeVisible();
}

export async function installPortalReportMock(page: Page) {
  const content = { sections: { learning: "이번 학기에 반복문을 배웠습니다.", growth: "문제를 스스로 나누어 해결했습니다.", nextGoal: "조건문과 반복문을 함께 사용합니다." }, attendanceReference: null, approvedWorkIds: [] };
  const state = { exists: false, failure: 0, report: { id: 901, enrollmentId: 51, semesterId: 101, phase: "ENDING", content, status: "DRAFT", version: 0, authorName: "Young", reviewedAt: null as string | null, published: false, publishedAt: null as string | null } };
  const calls: { method: string; path: string; body: Record<string, unknown> | null }[] = [];
  await page.route("**/api/v1/portfolio/students/*/works?*", route => route.fulfill({ json: { items: [], total: 0, page: 0, size: 20 } }));
  await page.route("**/api/v1/portal-reports/**", async route => {
    const req = route.request(), path = new URL(req.url()).pathname, body = req.method() === "GET" ? null : req.postDataJSON();
    calls.push({ method: req.method(), path, body });
    if (path.endsWith("/draft")) return route.fulfill({ status: 422, json: { status: 422, code: "PORTAL_REPORT_TEMPLATE_REQUIRED", message: "적용할 양식이 없습니다.", fieldErrors: {} } });
    if (path.endsWith("/feedback-source")) return route.fulfill({ json: [{ phase: "BEGINNING", body: "학기 초 적응 상태를 기록한 초안입니다.", version: 1 }] });
    if (req.method() === "GET") return route.fulfill({ status: state.exists ? 200 : 404, json: state.exists ? state.report : {} });
    if (state.failure) { const status = state.failure; state.failure = 0; if (status === 409) { state.exists = true; state.report.version++; } return route.fulfill({ status, json: {} }); }
    if (req.method() === "PUT") { state.exists = true; state.report.content = { sections: body.sections, attendanceReference: body.attendanceReference, approvedWorkIds: body.approvedWorkIds }; state.report.version++; state.report.status = "DRAFT"; state.report.reviewedAt = null; return route.fulfill({ json: state.report }); }
    if (path.endsWith("/review")) { state.report.version++; state.report.status = "REVIEWED"; state.report.reviewedAt = "2026-12-05T00:00:00Z"; return route.fulfill({ json: state.report }); }
    state.report.version++; state.report.status = "PUBLISHED"; state.report.published = true; state.report.publishedAt = "2026-12-05T00:00:00Z";
    return route.fulfill({ json: { kind: "REPORT", sections: state.report.content.sections } });
  });
  return { state, calls };
}
