import { mkdir } from "node:fs/promises";
import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

test("연결 과정을 다중 선택·전체 교체하고 409와 422를 복구한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { includeSecondCurriculumCourse: true });
  let version = 0; let ids = [71]; let failure = 0;
  const writes: unknown[] = [];
  await page.route("**/api/v1/certifications/1201/learning-data", (route) => route.fulfill({ json: { certificationId: 1201, version, courses: ids.map(id => ({ courseId: id, name: id === 71 ? "Python C1" : "Python C2" })), preparingStudentCount: 3, scope: "CAMPUS" } }));
  await page.route("**/api/v1/certifications/1201/courses", async (route) => {
    const body = route.request().postDataJSON(); writes.push(body);
    if (failure) { const status = failure; failure = 0; if (status === 409) version++; return route.fulfill({ status, json: { code: status === 409 ? "CERTIFICATION_VERSION_CONFLICT" : "REFERENCE_NOT_FOUND" } }); }
    expect(body.version).toBe(version); ids = body.courseIds; version++;
    return route.fulfill({ json: { certificationId: 1201, version, courses: ids.map(courseId => ({ courseId, name: "연결 과정" })), preparingStudentCount: 3, scope: "CAMPUS" } });
  });
  await page.goto("/certifications"); await loginAs(page, "관리자");
  const row = page.getByRole("row").filter({ hasText: "COS 3급" });
  await row.getByRole("button", { name: "과정 연결" }).click();
  let dialog = page.getByRole("dialog", { name: "연결 과정 수정" });
  await dialog.getByRole("checkbox").nth(1).check();
  await dialog.getByRole("button", { name: "연결 과정 저장" }).click();
  await expect(dialog).toHaveCount(0); expect((writes[0] as { courseIds: number[] }).courseIds).toHaveLength(2);
  await row.getByRole("button", { name: "과정 연결" }).click();
  dialog = page.getByRole("dialog", { name: "연결 과정 수정" });
  for (const box of await dialog.getByRole("checkbox").all()) await box.uncheck();
  await dialog.getByRole("button", { name: "연결 과정 저장" }).click();
  await expect(row).toContainText("연결 없음"); expect(writes[1]).toEqual({ courseIds: [], version: 1 });
  failure = 422; await row.getByRole("button", { name: "과정 연결" }).click();
  await dialog.getByRole("button", { name: "연결 과정 저장" }).click();
  await expect(dialog.getByRole("alert")).toContainText("선택한 과정을 연결할 수 없습니다");
  await dialog.getByRole("button", { name: "닫기", exact: true }).last().click();
  failure = 409; await row.getByRole("button", { name: "과정 연결" }).click();
  await dialog.getByRole("button", { name: "연결 과정 저장" }).click();
  await expect.poll(() => version).toBe(3);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("alert")).toContainText("최신 연결 과정");
  await dialog.getByRole("button", { name: "연결 과정 저장" }).click();
  await expect(dialog).toHaveCount(0); expect(writes.at(-1)).toEqual({ courseIds: [], version: 3 });
});

test("직원은 접수를 추가하고 같은 대회 결과를 연결·해제하며 충돌 후 재조회한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page);
  let rows: Record<string, unknown>[] = []; let failure = 0; let reads = 0;
  const writes: { method: string; body: Record<string, unknown> | null }[] = [];
  await page.route(/\/api\/v1\/contests\/1401\/registrations(?:\/\d+)?(?:\?.*)?$/, async (route) => {
    const method = route.request().method();
    if (method === "GET") { reads++; return route.fulfill({ json: rows }); }
    const body = method === "DELETE" ? null : route.request().postDataJSON(); writes.push({ method, body });
    if (failure) { const status = failure; failure = 0; if (status === 409) rows = rows.map(row => ({ ...row, version: Number(row.version) + 1 })); return route.fulfill({ status, json: { code: status === 409 ? "CONTEST_REGISTRATION_VERSION_CONFLICT" : "REFERENCE_NOT_FOUND" } }); }
    if (method === "DELETE") { expect(route.request().url()).toContain(`version=${rows[0].version}`); rows = []; return route.fulfill({ status: 204 }); }
    if (method === "PUT") expect(body.version).toBe(rows[0].version);
    const saved = { id: 3101, contestId: 1401, studentId: 4, studentName: "샘플학생01", grade: "초5", registrationStatus: body.registrationStatus, resultRecordId: body.resultRecordId, result: body.resultRecordId ? "AWARDED" : null, award: body.resultRecordId ? "장려상" : null, version: method === "POST" ? 0 : Number(rows[0].version) + 1 };
    rows = [saved]; return route.fulfill({ status: method === "POST" ? 201 : 200, json: saved });
  });
  await page.route("**/api/v1/students/4/contest-records", route => route.fulfill({ json: [1401, 1402].map((contestId, index) => ({ id: 4701 + index, studentId: 4, contestId, contestName: "대회", participatedOn: "2026-08-22", division: null, result: "AWARDED", award: "장려상", memo: null, version: 0 })) }));
  await page.goto("/contests"); await loginWithCredentials(page, "staff");
  const panel = page.getByRole("region", { name: /NYPC 참가 학생/ });
  await panel.getByRole("button", { name: "참가 학생 추가" }).click();
  let dialog = page.getByRole("dialog", { name: "참가 학생 추가" });
  await dialog.getByLabel("학생 이름").fill("샘플학생"); await dialog.getByRole("button", { name: "검색", exact: true }).click();
  await dialog.getByLabel("학생 선택").selectOption("4");
  await expect(dialog.getByLabel("결과 기록 연결").getByRole("option")).toHaveCount(2);
  await dialog.getByLabel("결과 기록 연결").selectOption("4701");
  await dialog.getByLabel("접수 상태").selectOption("SUBMITTED");
  await dialog.getByRole("button", { name: "접수 저장" }).click();
  await expect(panel).toContainText("수상 · 장려상");
  expect(writes[0].body).toEqual({ studentId: 4, registrationStatus: "SUBMITTED", resultRecordId: 4701 });
  await panel.getByRole("button", { name: "샘플학생01 접수 수정" }).click(); dialog = page.getByRole("dialog", { name: "접수 수정" });
  await dialog.getByLabel("접수 상태").selectOption("CANCELLED");
  await expect(dialog.getByLabel("결과 기록 연결")).toHaveValue("");
  await dialog.getByRole("button", { name: "접수 저장" }).click();
  await expect(panel).toContainText("결과 미연결"); expect(writes[1].body).toEqual({ registrationStatus: "CANCELLED", resultRecordId: null, version: 0 });
  await panel.getByRole("button", { name: "샘플학생01 접수 수정" }).click();
  failure = 422; await dialog.getByRole("button", { name: "접수 저장" }).click(); await expect(dialog.getByRole("alert")).toContainText("학생 또는");
  failure = 409; const before = reads; await dialog.getByRole("button", { name: "접수 저장" }).click();
  await expect(dialog.getByRole("alert")).toContainText("최신 명단"); await expect.poll(() => reads).toBeGreaterThan(before);
  await dialog.getByRole("button", { name: "닫기", exact: true }).last().click();
  await panel.getByRole("button", { name: "샘플학생01 접수 수정" }).click();
  await dialog.getByRole("button", { name: "잘못 등록한 접수 삭제" }).click();
  await dialog.getByRole("button", { name: "접수 삭제 확인" }).click();
  await expect(panel).toContainText("아직 접수 명단에 등록한 학생이 없습니다.");
});

test("강사는 담당 범위를 읽으며 편집 동작을 볼 수 없다", async ({ page }) => {
  await page.goto("/certifications"); await loginWithCredentials(page, "sample-teacher");
  await expect(page.getByText("담당 학생 기준").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "과정 연결" })).toHaveCount(0);
  await page.getByRole("navigation", { name: "자격증·대회 보기" }).getByRole("link", { name: "대회 참가" }).click();
  await expect(page.getByRole("region", { name: /NYPC 참가 학생/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "참가 학생 추가" })).toHaveCount(0);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) test(`${viewport.width}px 통합 화면 탭과 인접 행이 겹치지 않는다`, async ({ page }) => {
  await page.setViewportSize(viewport); await page.goto("/certifications"); await loginAs(page, "관리자");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("자격증·대회");
  const tabs = page.getByRole("navigation", { name: "자격증·대회 보기" });
  await expect(tabs.getByRole("link")).toHaveCount(2);
  const boxes = await tabs.getByRole("link").evaluateAll(links => links.map(link => { const r = link.getBoundingClientRect(); return { top: r.top, height: r.height, left: r.left, right: r.right }; }));
  expect(boxes[0].top).toBe(boxes[1].top); expect(boxes[0].height).toBeGreaterThanOrEqual(40); expect(boxes[0].right).toBeLessThan(boxes[1].left);
  await expect(page.getByRole("button", { name: "과정 연결" }).first()).toBeEnabled();
  if (process.env.CAPTURE_REVIEW) { await mkdir("docs/reviews/554-cert-contest", { recursive: true }); await page.screenshot({ path: `docs/reviews/554-cert-contest/certifications-${viewport.width}.png`, fullPage: true }); }
  await tabs.getByRole("link", { name: "대회 참가" }).click();
  await expect(page.getByRole("region", { name: /NYPC 참가 학생/ })).toContainText("수상 · 장려상");
  const rows = page.getByRole("region", { name: /NYPC 참가 학생/ }).getByRole("listitem");
  const rowBoxes = await rows.evaluateAll(items => items.map(item => { const r = item.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height, left: r.left, right: r.right }; }));
  expect(rowBoxes).toHaveLength(3);
  for (let index = 1; index < rowBoxes.length; index++) {
    expect(rowBoxes[index].top).toBeGreaterThanOrEqual(rowBoxes[index - 1].bottom);
    expect(rowBoxes[index].left).toBe(rowBoxes[0].left);
    // 첫 행 뒤의 행은 1px 구분선을 포함한다.
    expect(Math.abs(rowBoxes[index].height - rowBoxes[0].height)).toBeLessThanOrEqual(1);
  }
  expect(rowBoxes[0].right).toBeLessThanOrEqual(viewport.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.CAPTURE_REVIEW) await page.screenshot({ path: `docs/reviews/554-cert-contest/contests-${viewport.width}.png`, fullPage: true });
});

for (const account of ["sample-student", "sample-teacher"]) test(`${account} 권한 없는 접수 명단을 요청하지 않는다`, async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { capabilities: [] });
  const sensitive: string[] = [];
  page.on("request", request => { if (/\/(registrations|learning-data)(?:\?|$)/.test(request.url())) sensitive.push(request.url()); });
  await page.goto("/contests"); await loginWithCredentials(page, account);
  if (account === "sample-teacher") await expect(page).toHaveURL(/\/dashboard$/);
  else { await expect(page.getByRole("navigation", { name: "자격증·대회 보기" })).toBeVisible(); await expect(page.getByRole("button", { name: "참가 학생 추가" })).toHaveCount(0); await page.getByRole("navigation", { name: "자격증·대회 보기" }).getByRole("link", { name: "자격증", exact: true }).click(); await expect(page.getByText("COS 3급").first()).toBeVisible(); }
  expect(sensitive).toEqual([]);
});
