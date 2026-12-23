import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { installTeacherHomeMock } from "./support/teacher-home-mock";
import { classCampaign, classDelivery, installTeacherMessageMock } from "./support/teacher-message-mock";
import type { Page } from "@playwright/test";
const openAttendance = async (page: Page) => {
  await page.goto("/dashboard");
  await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "출결 확인", exact: true }).click();
};
const open = async (page: Page) => {
  await openAttendance(page);
  await page.getByRole("button", { name: "보호자 문자", exact: true }).click();
};
const prepare = async (page: Page) => {
  await page.getByRole("checkbox", { name: "이서윤 어머니" }).check();
  await page.getByLabel("문자 내용", { exact: true }).fill("샘플 문자: 도착 여부를 확인해 주세요.");
  await page.getByRole("button", { name: "문자 대상·내용 확인", exact: true }).click();
};
const send = async (page: Page) => { await prepare(page); await page.getByRole("dialog", { name: "보호자 문자를 발송할까요?" }).getByRole("button", { name: "문자 발송", exact: true }).click(); };

test("다중 보호자 선택·내용 편집 후 명시적으로만 발송하며 접수와 발송 완료를 구분한다", async ({ page }) => {
  const attendance = await installTeacherHomeMock(page); const mock = await installTeacherMessageMock(page); await open(page);
  await expect(page.getByRole("checkbox", { name: "샘플학생01 보호자 · 수신 불가" })).toBeDisabled();
  await expect(page.getByRole("checkbox", { name: "이서윤 아버지" })).toBeEnabled();
  await expect(page.getByRole("checkbox", { name: /휴원학생/ })).toHaveCount(0);
  expect(mock.writes).toHaveLength(0);
  await prepare(page); const confirmation = page.getByRole("dialog", { name: "보호자 문자를 발송할까요?" });
  await expect(confirmation).toContainText("이서윤 어머니"); await expect(confirmation).toContainText("샘플 문자: 도착 여부");
  expect(mock.writes).toHaveLength(0); await confirmation.getByRole("button", { name: "문자 발송", exact: true }).dblclick();
  await expect(page.getByRole("list", { name: "문자 수신 결과" })).toContainText("발송 대기");
  expect(mock.writes).toHaveLength(1); expect(mock.writes[0].recipients).toEqual([{ studentId: 5, guardianRelationId: 701 }]);
  expect(attendance.attendanceWrites).toHaveLength(0);
  await page.getByRole("button", { name: "문자 상태 다시 조회" }).click(); expect(mock.writes).toHaveLength(1);
});

test("발송 응답 유실과 새로고침은 저장한 키로 조회하고 새 발송을 만들지 않는다", async ({ page }) => {
  await installTeacherHomeMock(page); const mock = await installTeacherMessageMock(page, { lostResponse: true }); await open(page); await send(page);
  await expect(page.getByRole("alert")).toContainText("발송됐을 수 있으므로");
  await page.reload(); await page.getByRole("button", { name: "출결 확인", exact: true }).click();
  await expect(page.getByRole("button", { name: "보호자 문자" })).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("list", { name: "문자 수신 결과" })).toContainText("발송 대기");
  expect(mock.writes).toHaveLength(1); expect(mock.reads.some(path => path.endsWith(`/by-idempotency-key/${mock.writes[0].idempotencyKey}`))).toBeTruthy();
  const stored = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith("campus-os.teacher-message-request")));
  expect(stored).toHaveLength(1); expect(stored[0][1]).toBe(mock.writes[0].idempotencyKey);
});

test("두 탭에서 확인 창을 열어도 두 번째 탭은 기존 요청 키를 조회한다", async ({ page, context }) => {
  await installTeacherHomeMock(page); const first = await installTeacherMessageMock(page); await open(page); await prepare(page);
  const other = await context.newPage();
  try {
    await installAuthMock(other); await installTeacherHomeMock(other); const second = await installTeacherMessageMock(other);
    await open(other); await prepare(other);
    await page.getByRole("dialog", { name: "보호자 문자를 발송할까요?" }).getByRole("button", { name: "문자 발송", exact: true }).click();
    await expect(page.getByRole("list", { name: "문자 수신 결과" })).toBeVisible();
    second.setCampaign({ ...classCampaign, idempotencyKey: first.writes[0].idempotencyKey });
    await other.getByRole("dialog", { name: "보호자 문자를 발송할까요?" }).getByRole("button", { name: "문자 발송", exact: true }).click();
    await expect(other.getByRole("list", { name: "문자 수신 결과" })).toBeVisible();
    expect(first.writes).toHaveLength(1); expect(second.writes).toHaveLength(0);
    expect(second.reads.some(path => path.endsWith(`/by-idempotency-key/${first.writes[0].idempotencyKey}`))).toBeTruthy();
  } finally { await other.close(); }
});

test("FAILED만 최신 상태 확인과 재확인 후 재시도하고 UNKNOWN은 재시도하지 않는다", async ({ page }) => {
  await installTeacherHomeMock(page); const mock = await installTeacherMessageMock(page, { deliveryStatus: "FAILED" }); await open(page); await send(page);
  await page.getByRole("button", { name: "이서윤 실패 문자 재시도" }).click();
  expect(mock.retries).toHaveLength(0);
  await page.getByRole("dialog", { name: "실패한 문자만 재시도할까요?" }).getByRole("button", { name: "실패 문자 재시도", exact: true }).click();
  await expect(page.getByRole("list", { name: "문자 수신 결과" })).toContainText("발송 대기 · 시도 2회"); expect(mock.retries).toHaveLength(1);
});

test("UNKNOWN은 재발송 버튼 없이 조회와 데스크 확인을 안내한다", async ({ page }) => {
  await installTeacherHomeMock(page); const mock = await installTeacherMessageMock(page, { deliveryStatus: "UNKNOWN" }); await open(page); await send(page);
  await expect(page.getByText("실제 발송됐을 수 있어 재시도하지 않습니다.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: /실패 문자 재시도|새 문자 작성/ })).toHaveCount(0);
  await page.getByRole("button", { name: "문자 상태 다시 조회" }).click(); expect(mock.retries).toHaveLength(0); expect(mock.writes).toHaveLength(1);
});
for (const status of [403, 404, 409]) test(`응답 유실 뒤 ${status} 조회 실패는 새 발송이나 삭제로 처리하지 않는다`, async ({ page }) => {
  await installTeacherHomeMock(page); const mock = await installTeacherMessageMock(page, { lostResponse: true, lookupStatus: status }); await open(page); await send(page);
  await page.getByRole("button", { name: "문자 상태 다시 조회" }).click();
  await expect(page.getByRole("alert")).toContainText(status === 403 ? "문자 권한" : status === 404 ? "미발송으로 판단하지" : "상태가 변경");
  await expect(page.getByRole("button", { name: "문자 대상·내용 확인" })).toHaveCount(0); expect(mock.writes).toHaveLength(1);
});
test("문자 초안 ESC는 버리기 확인을 거치고 출결 재조회로 초안을 잃지 않는다", async ({ page }) => {
  await installTeacherHomeMock(page); const mock = await installTeacherMessageMock(page); await open(page);
  await page.getByLabel("문자 내용", { exact: true }).fill("아직 보내지 않은 긴 한국어 내용");
  await page.getByRole("button", { name: "출결 다시 불러오기" }).click();
  await expect(page.getByLabel("문자 내용", { exact: true })).toHaveValue("아직 보내지 않은 긴 한국어 내용");
  await page.keyboard.press("Escape"); await expect(page.getByRole("dialog", { name: "작성 중인 내용이 있어요" })).toBeVisible();
  await page.getByRole("dialog", { name: "작성 중인 내용이 있어요" }).getByRole("button", { name: "닫기" }).click();
  await expect(page.getByRole("button", { name: "출결 확인", exact: true })).toBeFocused(); expect(mock.writes).toHaveLength(0);
});

test("응답 유실 후 다시 접수는 같은 요청 키·본문·관계만 재사용한다", async ({ page }) => {
  await installTeacherHomeMock(page); const mock = await installTeacherMessageMock(page, { lostResponse: true }); await open(page); await send(page);
  await page.getByRole("button", { name: "같은 요청 다시 접수" }).click();
  await page.getByRole("dialog", { name: "같은 요청으로 다시 접수할까요?" }).getByRole("button", { name: "같은 요청 접수", exact: true }).click();
  await expect(page.getByRole("list", { name: "문자 수신 결과" })).toBeVisible();
  expect(mock.writes).toHaveLength(2); expect(mock.writes[1]).toEqual(mock.writes[0]);
});

test("재시도 직전 UNKNOWN으로 바뀐 결과와 3회 시도 결과는 재시도하지 않는다", async ({ page }) => {
  await installTeacherHomeMock(page); const mock = await installTeacherMessageMock(page, { deliveryStatus: "FAILED" }); await open(page); await send(page);
  await expect(page.getByRole("button", { name: "이서윤 실패 문자 재시도" })).toBeVisible();
  mock.setCampaign({ ...classCampaign, idempotencyKey: mock.writes[0].idempotencyKey, recipients: [{ ...classDelivery, status: "UNKNOWN", attemptCount: 1 }] });
  await page.getByRole("button", { name: "이서윤 실패 문자 재시도" }).click();
  await expect(page.getByRole("alert")).toContainText("재시도할 수 없는 상태"); expect(mock.retries).toHaveLength(0);
  mock.setCampaign({ ...classCampaign, idempotencyKey: mock.writes[0].idempotencyKey, recipients: [{ ...classDelivery, status: "FAILED", attemptCount: 3, retryable: true }] });
  await page.getByRole("button", { name: "문자 상태 다시 조회" }).click();
  await expect(page.getByRole("list", { name: "문자 수신 결과" })).toContainText("시도 3회");
  await expect(page.getByRole("button", { name: /실패 문자 재시도/ })).toHaveCount(0); expect(mock.retries).toHaveLength(0);
});

test("받는 보호자 조회 실패는 실패 상태를 남기며 발송을 열지 않는다", async ({ page }) => {
  await installTeacherHomeMock(page); const options = { recipientStatus: 403 }; const mock = await installTeacherMessageMock(page, options); await openAttendance(page);
  await expect(page.getByRole("alert")).toContainText("받는 보호자를 불러오지 못했습니다");
  await expect(page.getByRole("button", { name: "문자 대상·내용 확인" })).toHaveCount(0);
  options.recipientStatus = 0; await page.getByRole("button", { name: "문자 대상 다시 불러오기" }).click();
  await expect(page.getByRole("checkbox", { name: "이서윤 어머니" })).toBeEnabled(); expect(mock.writes).toHaveLength(0);
});

for (const source of [null, "KIOSK", "INSTRUCTOR", "OPERATOR", "FUTURE_SOURCE"]) test(`확인된 출결은 입력 출처 ${source}를 추측 없이 표시한다`, async ({ page }) => {
  await installTeacherHomeMock(page, { inputSource: source }); await open(page);
  const row = page.getByRole("list", { name: "수업 출결", exact: true }).getByRole("listitem").filter({ hasText: "샘플학생01" });
  await expect(row).toContainText("확인 09:57");
  await expect(row).not.toContainText("입력 출처");
  if (source && source !== "FUTURE_SOURCE") await expect(row).toContainText(source === "KIOSK" ? "키오스크" : source === "INSTRUCTOR" ? "강사 입력" : "운영자 입력");
  if (source !== "KIOSK") await expect(row).not.toContainText("키오스크");
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) test(`${viewport.width}px 문자 편집과 확인 창은 긴 한국어·키보드·인접 입력을 유지한다`, async ({ page }, testInfo) => {
  await page.setViewportSize(viewport); await installTeacherHomeMock(page, { longName: true, extraStudents: 6, inputSource: "KIOSK" }); await installTeacherMessageMock(page); await open(page);
  const toggle = page.getByRole("button", { name: "보호자 문자" });
  const editor = page.getByRole("textbox", { name: "문자 내용" });
  await expect(editor).toBeFocused();
  expect(await toggle.evaluate(button => document.getElementById(button.getAttribute("aria-controls")!)?.contains(document.activeElement))).toBe(true);
  await expect(editor).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "문자 대상·내용 확인" })).toBeInViewport({ ratio: 1 });
  if (viewport.width >= 768) {
    const rows = await page.getByRole("group", { name: "문자 대상 선택" }).getByRole("checkbox").evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().y));
    expect(rows[1] - rows[0]).toBeLessThanOrEqual(56);
    const students = page.getByRole("list", { name: "수업 출결", exact: true }).getByRole("listitem");
    await expect(students.first()).toBeInViewport({ ratio: 1 });
    await expect(students.nth(2)).toBeInViewport({ ratio: 1 });
  }
  await page.screenshot({ path: testInfo.outputPath(`expanded-${viewport.width}.png`) });
  const reload = page.getByRole("button", { name: "문자 대상 다시 불러오기" });
  await reload.click();
  await expect(editor).toBeVisible();
  await expect(reload).toBeFocused();
  await page.getByRole("button", { name: "대상 선택", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "이서윤 어머니" })).toBeFocused();
  await page.getByRole("checkbox", { name: "이서윤 어머니" }).check();
  const content = "안녕하세요. 오늘 수업의 출결을 확인하고 있습니다. 보호자님께서는 학생의 도착 여부를 확인해 주세요. ".repeat(4);
  const textarea = page.getByRole("textbox", { name: "문자 내용", exact: true }); await textarea.fill(content); await textarea.scrollIntoViewIfNeeded();
  const bounds = await page.getByRole("region", { name: "보호자 문자", exact: true }).evaluate(el => ({ width: el.clientWidth, scrollWidth: el.scrollWidth }));
  expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.width + 1);
  const box = await textarea.boundingBox(); expect(box).not.toBeNull(); expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
  await page.screenshot({ path: testInfo.outputPath(`teacher-message-${viewport.width}.png`), fullPage: true });
  await textarea.press("Tab"); await expect(page.getByRole("button", { name: "문자 대상·내용 확인" })).toBeFocused(); await page.keyboard.press("Enter");
  const confirmation = page.getByRole("dialog", { name: "보호자 문자를 발송할까요?" }); await expect(confirmation).toContainText(content);
  const modal = await confirmation.boundingBox(); expect(modal!.x).toBeGreaterThanOrEqual(0); expect(modal!.x + modal!.width).toBeLessThanOrEqual(viewport.width);
  await page.screenshot({ path: testInfo.outputPath(`teacher-message-confirm-${viewport.width}.png`), fullPage: true });
  await page.keyboard.press("Escape"); await expect(textarea).toHaveValue(content);
});

test("받는 보호자가 없으면 작성기 대신 안내만 표시한다", async ({ page }) => {
  await installTeacherHomeMock(page);
  await page.route("**/teacher-class-actions/sessions/*/recipients", route => route.fulfill({ json: [] }));
  await open(page);
  await expect(page.getByText("문자를 받을 보호자가 없어요.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "문자 내용" })).toHaveCount(0);
});

for (const [deliveryStatus, label] of [["FAILED", "발송 실패"], ["UNKNOWN", "결과 미확인"]]) test(`${deliveryStatus} 결과 복구 시 자동으로 펼치고 접어도 경고를 표시한다`, async ({ page }) => {
  await installTeacherHomeMock(page);
  const mock = await installTeacherMessageMock(page, { deliveryStatus });
  await open(page);
  await send(page);
  await expect(page.getByRole("list", { name: "문자 수신 결과" })).toContainText(label);
  await page.reload();
  await page.getByRole("button", { name: "출결 확인", exact: true }).click();
  const toggle = page.getByRole("button", { name: "보호자 문자" });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText(/문자 요청이 접수됐습니다/)).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("list", { name: "문자 수신 결과" })).toContainText(label);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText(label, { exact: true })).toBeVisible();
  expect(mock.writes).toHaveLength(1);
});

test.describe("터치 출결 창", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("펼치면 키보드를 열지 않고 작성 영역으로 이동한다", async ({ page }) => {
    await installTeacherHomeMock(page, { extraStudents: 6 });
    await installTeacherMessageMock(page);
    await openAttendance(page);
    await page.getByRole("button", { name: "보호자 문자" }).tap();
    const editor = page.getByRole("textbox", { name: "문자 내용" });
    await expect(editor).toBeInViewport({ ratio: 1 });
    await expect(editor).not.toBeFocused();
    await expect(page.getByRole("button", { name: "문자 대상·내용 확인" })).toBeInViewport({ ratio: 1 });
  });
});
