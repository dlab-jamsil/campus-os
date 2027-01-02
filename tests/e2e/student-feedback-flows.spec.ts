import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { installReportReviewMock } from "./support/report-review-fixture";

test("학생 기록만 허용된 강사는 서버 담당 학생과 마스킹 상세를 읽고 수정할 수 없다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: ["STUDENT_RECORDS"] });
  await page.goto("/students");
  await loginAs(page, "Young 강사");
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await expect(page.getByText("담당 학생의 연락처는 마스킹되며 기본정보는 읽기만 가능합니다.")).toBeVisible();
  await page.getByRole("tab", { name: "기본정보", exact: true }).click();
  await expect(page.getByText("010-****-2222", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "기본정보 수정", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "기본정보 저장" })).toHaveCount(0);
});

test("관리자는 엑셀 모드에서 전체 학생 상세 셀을 한 번에 선택하고 개별 상세를 연다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { includeSecondStudent: true });
  await page.goto("/students");
  await loginAs(page, "관리자");

  await page.getByRole("button", { name: "전체 정보", exact: true }).click();
  const table = page.getByRole("table", { name: "학생 정보 엑셀 모드" });
  await expect(table).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "생년월일" })).toHaveCount(0);
  for (const value of ["토 10:00", "practice", "https://github.com/example", "010-0000-3456"]) await expect(table.getByRole("cell", { name: value }).first()).toBeVisible();
  await expect(table.getByRole("cell", { name: "010-0000-2222" })).toBeVisible();
  await expect(table.getByRole("cell", { name: "010-0000-2223" })).toBeVisible();

  const selectedText = await table.evaluate((element) => {
    const rows = element.querySelectorAll("tbody tr");
    const range = document.createRange();
    range.setStartBefore(rows[0]);
    range.setEndAfter(rows[1]);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return selection?.toString() ?? "";
  });
  expect(selectedText).toContain("샘플학생01");
  expect(selectedText).toContain("이서윤");

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(table.getByRole("rowheader", { name: "샘플학생01" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(await table.locator("xpath=..").evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);

  await page.getByRole("button", { name: "이서윤 상세 열기" }).click();
  await expect(page.getByRole("heading", { name: "이서윤", exact: true })).toBeVisible();
});

test("관리자는 stable student ID로 기본정보와 보호자 관계를 별도 저장한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "샘플학생01 상세 열기" }).click();
  await page.getByRole("tab", { name: "기본정보", exact: true }).click();
  await page.getByRole("button", { name: "기본정보 수정", exact: true }).click();
  await expect(page.getByLabel(/보호자 .* 이메일/)).toHaveCount(0);
  await expect(page.getByLabel("이메일", { exact: true })).toBeVisible();
  await page.getByLabel("결제 연락처", { exact: true }).fill("010-0000-3456");
  await page.getByLabel("이름", { exact: true }).fill("변경된 학생");
  await page.getByRole("button", { name: "변경 내용 확인", exact: true }).click();
  await page.getByRole("button", { name: "변경 사항 저장", exact: true }).click();
  await expect(page.getByText("변경된 학생 학생 기본정보를 저장했습니다.")).toBeVisible();
  await expect(page.getByRole("button", { name: "변경된 학생 상세 열기" })).toBeVisible();
  await page.getByRole("tab", { name: "보호자 연락", exact: true }).click();
  await page.getByRole("button", { name: "보호자 정보 수정", exact: true }).click();
  await page.getByLabel("보호자 1 관계").selectOption("FATHER");
  await page.getByRole("button", { name: "변경 내용 확인", exact: true }).click();
  await page.getByRole("button", { name: "변경 사항 저장", exact: true }).click();
  await expect.poll(() => mock.getStudentMutations()).toEqual([
    expect.objectContaining({ path: "/api/v1/students/4", body: expect.objectContaining({ paymentPhone: "010-0000-3456", name: "변경된 학생" }) }),
    expect.objectContaining({ path: "/api/v1/students/4/guardians", body: expect.objectContaining({ guardians: expect.arrayContaining([expect.objectContaining({ guardianId: 41, relationship: "FATHER" })]) }) }),
  ]);
});

test("학생 상세에서 자격증 이력을 저장하고 별도 화면에서 자격증 안내를 관리한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("tab", { name: "학습", exact: true }).click();

  await expect(page.getByText("COS 3급", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/준비 중 · 목표일 2026-12-20/)).toBeVisible();
  await page.getByRole("button", { name: "COS 3급 이력 수정", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "자격증 이력 수정" });
  await editor.getByLabel("상태").selectOption("ACQUIRED");
  await editor.getByLabel("취득일").fill("2026-11-30");
  await editor.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("학생 자격증을 저장했습니다.", { exact: true })).toBeVisible();
  await expect(page.getByText(/취득 · 취득일 2026-11-30/)).toBeVisible();

  await page.getByRole("button", { name: "자격증 추가", exact: true }).click();
  const creator = page.getByRole("dialog", { name: "자격증 이력 추가" });
  await creator.getByLabel("자격증").selectOption({ label: "COS Pro 3급" });
  await creator.getByLabel("상태").selectOption("PLANNED");
  await expect(creator.getByLabel("목표일")).toHaveCount(0);
  await creator.getByLabel("상태").selectOption("PREPARING");
  await creator.getByLabel("목표일").fill("2027-02-15");
  await creator.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("COS Pro 3급", { exact: true }).first()).toBeVisible();

  await page.getByRole("link", { name: "자격증·대회", exact: true }).click();
  await page.getByRole("button", { name: "자격증 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "자격증 추가" });
  await dialog.getByLabel("자격증 이름").fill("Python 기초 인증");
  await dialog.getByLabel("발급 기관").fill("예시");
  await dialog.getByLabel("소개").fill("Python 핵심 개념을 확인합니다.");
  await dialog.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("Python 기초 인증", { exact: true })).toBeVisible();

  expect(mock.getCertificationMutations()).toEqual(expect.arrayContaining([
    expect.objectContaining({ path: "/api/v1/students/4/certifications/1301", method: "PUT", body: expect.objectContaining({ status: "ACQUIRED", acquiredAt: "2026-11-30", targetDate: "2026-12-20", version: 0 }) }),
    expect.objectContaining({ path: "/api/v1/students/4/certifications", method: "POST", body: expect.objectContaining({ certificationId: 1202, status: "PREPARING", targetDate: "2027-02-15" }) }),
    expect.objectContaining({ path: "/api/v1/certifications", method: "POST", body: { name: "Python 기초 인증", issuer: "예시", description: "Python 핵심 개념을 확인합니다.", informationUrl: null } }),
  ]));
});

test("자격증 관리 목록은 비교 가능한 열과 모바일 의미 라벨을 유지한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page);
  await page.goto("/certifications");
  await loginAs(page, "관리자");

  const table = page.getByRole("table", { name: "자격증 관리 목록" });
  await expect(table).toBeVisible();
  await expect(table.getByRole("columnheader")).toHaveText([
    "자격증", "연결 과정", "준비 학생", "소개", "상태", "공식 안내", "관리",
  ]);
  await expect(table.getByRole("row")).toHaveCount(3);
  const informationLink = table.getByRole("link", { name: "열기" }).first();
  await expect(informationLink).toHaveCSS("color", "rgb(20, 24, 31)");
  await expect(informationLink).toHaveCSS("text-decoration-line", "underline");
  await expect(table.getByRole("button", { name: "수정" }).first()).toBeVisible();

  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(table.getByText("공식 안내").last()).toBeVisible();
  let bounds = await table.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(768);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(table.getByText("연결 과정").last()).toBeVisible();
  bounds = await table.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
});

test("관리자는 학생을 실제 반과 대표 보호자로 등록한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "학생 등록", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "학생 등록" });
  await expect(dialog.getByLabel(/보호자 이메일/)).toHaveCount(0);
  await dialog.getByLabel("학생명").fill("신규학생");
  await dialog.getByLabel("학년", { exact: true }).selectOption("초5");
  await dialog.getByLabel("최초 반", { exact: true }).selectOption("46007");
  await dialog.getByLabel("대표 보호자 연락처").fill("010-0000-3333");
  await dialog.getByRole("button", { name: "등록", exact: true }).click();

  await expect(page.getByRole("heading", { name: "신규학생", exact: true })).toBeVisible();
  expect(mock.getStudentMutations()).toContainEqual(expect.objectContaining({ path: "/api/v1/students", body: expect.objectContaining({
    name: "신규학생", classId: 46007, initialStageId: null,
    guardians: [expect.objectContaining({ name: null, relationship: "MOTHER", primary: true })],
  }) }));
});

test("보호자명 없이 학생을 등록하고 이름이 없는 보호자는 관계나 '보호자'로 표시한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { unnamedGuardians: true });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  const row = page.getByRole("row", { name: /샘플학생01/ });
  const guardian = row.getByText(/^보호자\s*010-0000-5678$/);
  await expect(guardian).toBeVisible();
  await expect(guardian.getByText("010-0000-5678", { exact: true })).toBeVisible();
  await expect(row).not.toContainText("이름 미확인");

  await row.click();
  await page.getByRole("tab", { name: "보호자 연락", exact: true }).click();
  const primary = page.getByLabel("대표 보호자 정보");
  await expect(primary.locator("strong")).toHaveText("어머니");
  await expect(primary.locator("small")).toHaveText("대표 연락처");
  const contacts = page.locator("article").filter({ has: page.getByRole("heading", { name: "보호자", exact: true }) }).getByRole("listitem");
  await expect(contacts.nth(0).locator("strong")).toHaveText("어머니");
  await expect(contacts.nth(1).locator("strong")).toHaveText("아버지");
  await expect(page.locator("main")).not.toContainText("이름 미확인");

  await page.getByRole("button", { name: "보호자 정보 수정", exact: true }).click();
  await page.getByLabel("보호자 1 전화번호").fill("010-0000-5679");
  await page.getByRole("button", { name: "변경 내용 확인", exact: true }).click();
  await expect(page.getByText(/보호자: 어머니 010-0000-5679 \(대표\)/)).toBeVisible();
  await page.getByRole("button", { name: "변경 사항 저장", exact: true }).click();
  await expect.poll(() => mock.getStudentMutations()).toContainEqual(expect.objectContaining({ path: "/api/v1/students/4/guardians", body: expect.objectContaining({ guardians: expect.arrayContaining([expect.objectContaining({ guardianId: 41, name: null, phone: "010-0000-5679" })]) }) }));

  await page.getByRole("button", { name: "학생 등록", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "학생 등록" });
  await expect(dialog.getByLabel("대표 보호자 이름")).toHaveCount(0);
  await dialog.getByLabel("학생명").fill("신규학생");
  await dialog.getByLabel("학년", { exact: true }).selectOption("초5");
  await dialog.getByLabel("최초 반", { exact: true }).selectOption("46007");
  await dialog.getByLabel("대표 보호자 연락처").fill("010-0000-3333");
  await dialog.getByRole("button", { name: "등록", exact: true }).click();
  await expect(page.getByRole("heading", { name: "신규학생", exact: true })).toBeVisible();
  expect(mock.getStudentMutations()).toContainEqual(expect.objectContaining({ path: "/api/v1/students", body: expect.objectContaining({
    guardians: [expect.objectContaining({ name: null, phone: "010-0000-3333", relationship: "MOTHER", primary: true })],
  }) }));
});

test("학생 상세에서 보호자 연락처를 수정하고 피드백 영역을 유지한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("tab", { name: "보호자 연락", exact: true }).click();
  await expect(page.getByLabel("대표 보호자 정보")).toContainText("어머니");
  await expect(page.getByLabel("대표 보호자 정보")).toContainText("010-0000-5678");
  await expect(page.getByLabel("대표 보호자 정보")).toContainText("문자 우선");
  await page.getByRole("button", { name: "보호자 정보 수정", exact: true }).click();
  await page.getByLabel("보호자 1 전화번호").fill("010-0000-5679");
  await page.getByRole("button", { name: "변경 내용 확인", exact: true }).click();
  await page.getByRole("button", { name: "변경 사항 저장", exact: true }).click();
  expect(mock.getStudentMutations()).toContainEqual(expect.objectContaining({ path: "/api/v1/students/4/guardians", body: expect.objectContaining({ guardians: expect.arrayContaining([expect.objectContaining({ guardianId: 41, name: "김보호", phone: "010-0000-5679" })]) }) }));
  await expect(page.getByLabel("학생 피드백 학기")).toBeVisible();
  // 학기 피드백 문자는 리포트로 통합되어 학생 상세에서 문자를 쓰거나 보내지 않는다(백엔드 #542).
  await expect(page.getByRole("button", { name: "문자로 전송" })).toHaveCount(0);
  expect(mock.getFeedbackMutations()).toHaveLength(0);
});

test("학생 등록 후에도 보호자를 추가하고 기존 관계를 삭제한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("tab", { name: "보호자 연락", exact: true }).click();

  await page.getByRole("button", { name: "보호자 정보 수정", exact: true }).click();
  await expect(page.getByRole("button", { name: "보호자 1 삭제" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "보호자 2 삭제" })).toBeVisible();
  await page.getByRole("button", { name: "보호자 추가" }).click();
  await page.getByLabel("보호자 3 전화번호").fill("010-0000-3434");
  await page.getByLabel("보호자 3 관계").selectOption("GRANDMOTHER");
  await page.getByRole("button", { name: "변경 내용 확인", exact: true }).click();
  await page.getByRole("button", { name: "변경 사항 저장", exact: true }).click();
  expect(mock.getStudentMutations()).toContainEqual(expect.objectContaining({ path: "/api/v1/students/4/guardians", body: expect.objectContaining({ guardians: expect.arrayContaining([expect.objectContaining({ guardianId: null, name: null, phone: "010-0000-3434", relationship: "GRANDMOTHER" })]) }) }));

  await page.getByRole("button", { name: "보호자 정보 수정", exact: true }).click();
  await page.getByRole("button", { name: "보호자 2 삭제" }).click();
  await page.getByRole("button", { name: "변경 내용 확인", exact: true }).click();
  await page.getByRole("button", { name: "변경 사항 저장", exact: true }).click();
  const mutations = mock.getStudentMutations().filter((mutation) => mutation.path.endsWith("/guardians"));
  expect((mutations.at(-1)?.body.guardians as unknown[])).toHaveLength(1);
});

test("종료된 수강의 과거 학기 피드백도 학생 이력에서 조회한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { includeHistoricalFeedback: true });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("tab", { name: "보호자 연락", exact: true }).click();
  await page.getByLabel("학생 피드백 학기").selectOption("100");
  await expect(page.getByRole("button", { name: /Python B2/ })).toHaveCount(0);
  await expect(page.getByText("지난 학기 성장 기록입니다.")).toBeVisible();
  await expect(page.getByText(/학기 초 · Python B2/)).toBeVisible();
  await page.getByRole("button", { name: "학기 중" }).click();
  await expect(page.getByRole("button", { name: "학기 중" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("작성 필요", { exact: true })).toHaveCount(0);
  await expect(page.getByText("지난 학기 성장 기록입니다.")).toBeVisible();
});

test("학생 상세에서 별도 연락을 기록하면 메시지 없이 피드백 연락을 완료한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("tab", { name: "보호자 연락", exact: true }).click();
  await page.getByRole("button", { name: "학기 중" }).click();
  await page.getByRole("button", { name: "별도 연락 기록" }).click();
  const recorder = page.getByRole("region", { name: "별도 연락 기록" });
  await recorder.getByLabel("연락 방법").selectOption("kakao");
  await recorder.getByLabel("연락 대상").selectOption("31");
  await recorder.getByLabel("별도 연락 내용").fill("카카오톡으로 프로젝트 준비물과 다음 수업 일정을 안내했습니다.");
  await recorder.getByRole("button", { name: "연락 기록 저장" }).click();

  await expect(page.getByText("샘플학생01 학기 중 연락 기록을 저장했습니다.")).toBeVisible();
  await expect(recorder.getByLabel("선택한 단계의 연락 기록").getByText("카카오톡", { exact: true })).toBeVisible();
  await expect(recorder.getByText("카카오톡으로 프로젝트 준비물과 다음 수업 일정을 안내했습니다.")).toBeVisible();
  expect(mock.getFeedbackMutations()).toContainEqual(expect.objectContaining({
    channel: "KAKAO",
    guardianRelationId: 31,
    note: "카카오톡으로 프로젝트 준비물과 다음 수업 일정을 안내했습니다.",
  }));
});

// 학기 피드백 문자는 리포트로 통합됐다(백엔드 #542). 강사 홈 탭은 리포트 작성 현황(BE #533)을 보여 주고 행에서 리포트로 이동한다.
test("강사 홈 리포트 탭은 서버 상태별 개수로 작성할 리포트와 검토 대기를 세고 행에서 해당 리포트를 연다", async ({ page }) => {
  const mock = await installReportReviewMock(page);
  await page.goto("/");
  await loginAs(page, "Young 강사");
  const tab = page.getByRole("tab", { name: /담당 학생 리포트/ });
  await expect(tab.getByLabel("작성할 리포트 5명")).toHaveText("5");
  await tab.click();
  const panel = page.getByRole("tabpanel", { name: /담당 학생 리포트/ });
  await expect(panel.getByRole("progressbar", { name: "학기 초 리포트 14% 공개" })).toHaveAttribute("aria-valuenow", "14");
  await expect(panel).toContainText("1/7명 공개 · 작성할 리포트 5명 · 검토 대기 1명");
  expect(mock.calls.filter(call => call.path.endsWith("/portal-reports")).at(-1)?.query).toContain("phase=BEGINNING");
  await panel.getByRole("group", { name: "리포트 유형" }).getByRole("button", { name: "학기 중" }).click();
  await expect.poll(() => mock.calls.filter(call => call.path.endsWith("/portal-reports")).at(-1)?.query).toContain("phase=MIDDLE");
  await panel.getByRole("button", { name: /^담당학생04 Python C1 학기 중 리포트 열기, 반려됨/ }).click();
  await expect(page).toHaveURL(/\/feedback\?.*view=report.*enrollment=54/);
  await expect(page).toHaveURL(/phase=MIDDLE/);
  await expect(page.getByRole("tab", { name: "포털 리포트", exact: true })).toHaveAttribute("aria-selected", "true");
});

test("강사 홈의 작성 현황 전체 보기는 같은 학기와 유형의 작성 현황 탭을 연다", async ({ page }) => {
  await installReportReviewMock(page);
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("tab", { name: /담당 학생 리포트/ }).click();
  await page.getByRole("button", { name: "작성 현황 전체 보기" }).click();
  await expect(page).toHaveURL(/view=progress/);
  await expect(page.getByRole("tab", { name: "작성 현황", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("report-progress-panel").getByRole("listitem")).toHaveCount(7);
});

for (const [width, height] of [[1280, 720], [768, 1024], [390, 844]]) test(`${width}px 강사 홈 리포트 탭은 보조 패널 안에 컨트롤과 전체 담당 학생을 둔다`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await installReportReviewMock(page);
  await page.goto("/");
  await loginAs(page, "Young 강사");
  const recordsTab = page.getByRole("tab", { name: /확인할 기록/ });
  const reportTab = page.getByRole("tab", { name: /담당 학생 리포트/ });
  await recordsTab.focus();
  await recordsTab.press("ArrowRight");
  await expect(reportTab).toBeFocused();
  await expect(reportTab).toHaveAttribute("aria-selected", "true");
  const panel = page.getByRole("tabpanel", { name: /담당 학생 리포트/ });
  await expect(panel.getByLabel("피드백 학기")).toHaveValue("101");
  const phaseGroup = panel.getByRole("group", { name: "리포트 유형" });
  const [panelBox, phaseBox] = await Promise.all([panel.boundingBox(), phaseGroup.boundingBox()]);
  expect(phaseBox!.x).toBeGreaterThanOrEqual(panelBox!.x);
  expect(phaseBox!.x + phaseBox!.width).toBeLessThanOrEqual(panelBox!.x + panelBox!.width);
  expect(panelBox!.x + panelBox!.width).toBeLessThanOrEqual(width);
  expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const targets = panel.getByLabel("담당 학생 리포트 대상").getByRole("button");
  await expect(targets).toHaveCount(7);
  await targets.last().scrollIntoViewIfNeeded();
  await expect(targets.last()).toContainText("담당학생06");
  await expect(targets.last()).toContainText("공개됨");
  if (process.env.REPORT_REVIEW_SHOTS) { await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); await reportTab.evaluate((element) => element.scrollIntoView({ block: "start" })); await page.screenshot({ path: `${process.env.REPORT_REVIEW_SHOTS}/229-teacher-home-${width}.png` }); }
});

for (const width of [390, 768, 1280]) test(`학생 상세 피드백은 지난 문자를 읽고 학기 리포트 상태에서 리포트로 이동한다 (${width})`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
  await installReportReviewMock(page);
  await page.route(/\/api\/v1\/feedback(\/deliveries)?\?/, route =>
    route.fulfill({ json: { items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 } }));
  await page.goto("/students?student=4");
  await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "보호자 연락", exact: true }).click();
  const history = page.getByLabel("지난 피드백 문자");
  await expect(history).toContainText("이 학기에 보낸 피드백 문자가 없습니다.");
  await expect(page.getByLabel("피드백 문자 내용")).toHaveCount(0);
  const report = page.getByRole("group", { name: "Python C1 학기 초 리포트" });
  await expect(report).toContainText("작성 전");
  await expect(report).toContainText("학기 피드백 문자는 학기별 리포트로 바뀌었어요.");
  const open = report.getByRole("button", { name: "리포트 작성" });
  const box = await open.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  expect(box!.height).toBeGreaterThanOrEqual(width <= 900 ? 44 : 36);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  if (process.env.REPORT_REVIEW_SHOTS) { await report.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.REPORT_REVIEW_SHOTS}/229-student-feedback-${width}.png` }); }
  await open.click();
  await expect(page).toHaveURL(/\/feedback\?.*view=report.*enrollment=51/);
  await expect(page.getByRole("button", { name: "작성하기", exact: true })).toBeVisible();
});

test("피드백 작성 권한이 없는 강사의 학생 상세에는 리포트 이동 버튼이 없다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: ["STUDENT_RECORDS"] });
  await page.goto("/students?student=4");
  await loginAs(page, "Young 강사");
  await page.getByRole("tab", { name: "보호자 연락", exact: true }).click();
  await expect(page.getByRole("button", { name: /^리포트 (작성|열기)$/ })).toHaveCount(0);
});
