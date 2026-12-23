import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("학생 기록만 허용된 강사는 서버 담당 학생과 마스킹 상세를 읽고 수정할 수 없다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: ["STUDENT_RECORDS"] });
  await page.goto("/students");
  await loginAs(page, "Young 강사");
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await expect(page.getByText("담당 학생의 연락처는 마스킹되며 기본정보는 읽기만 가능합니다.")).toBeVisible();
  await page.getByRole("button", { name: "기본정보", exact: true }).click();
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
  await expect(table.getByRole("columnheader", { name: "생년월일" })).toBeVisible();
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
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("button", { name: "기본정보", exact: true }).click();
  await page.getByRole("button", { name: "기본정보 수정", exact: true }).click();
  await expect(page.getByLabel(/보호자 .* 이메일/)).toHaveCount(0);
  await expect(page.getByLabel("이메일", { exact: true })).toBeVisible();
  await page.getByLabel("이름", { exact: true }).fill("변경된 학생");
  await page.getByRole("button", { name: "변경 내용 확인", exact: true }).click();
  await page.getByRole("button", { name: "변경 사항 저장", exact: true }).click();
  await expect(page.getByText("변경된 학생 학생 기본정보를 저장했습니다.")).toBeVisible();
  await page.getByRole("button", { name: "보호자 연락", exact: true }).click();
  await page.getByRole("button", { name: "보호자 정보 수정", exact: true }).click();
  await page.getByLabel("보호자 1 관계").selectOption("FATHER");
  await page.getByRole("button", { name: "변경 내용 확인", exact: true }).click();
  await page.getByRole("button", { name: "변경 사항 저장", exact: true }).click();
  await expect.poll(() => mock.getStudentMutations()).toEqual([
    expect.objectContaining({ path: "/api/v1/students/4", body: expect.objectContaining({ name: "변경된 학생" }) }),
    expect.objectContaining({ path: "/api/v1/students/4/guardians", body: expect.objectContaining({ guardians: expect.arrayContaining([expect.objectContaining({ guardianId: 41, relationship: "FATHER" })]) }) }),
  ]);
});

test("학생 상세에서 자격증 이력을 저장하고 별도 화면에서 자격증 안내를 관리한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("button", { name: "학습", exact: true }).click();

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
  const row = page.getByRole("row", { name: /샘플학생01/ });
  const guardian = row.getByText(/^보호자\s*010-0000-5678$/);
  await expect(guardian).toBeVisible();
  await expect(guardian.getByText("010-0000-5678", { exact: true })).toBeVisible();
  await expect(row).not.toContainText("이름 미확인");

  await row.click();
  await page.getByRole("button", { name: "보호자 연락", exact: true }).click();
  const primary = page.getByLabel("대표 보호자 정보");
  await expect(primary.locator("strong")).toHaveText("어머니");
  await expect(primary.locator("small")).toHaveText("대표 연락처");
  const contacts = page.locator("article").filter({ has: page.getByRole("heading", { name: "보호자", exact: true }) }).getByRole("listitem");
  await expect(contacts.nth(0).locator("strong")).toHaveText("어머니");
  await expect(contacts.nth(1).locator("strong")).toHaveText("아버지");
  await expect(page.getByLabel("문자 수신 보호자")).toContainText("어머니 · 대표");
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

test("학생 상세에서 보호자 연락처를 수정하고 선택한 보호자에게 문자를 전송한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("button", { name: "보호자 연락", exact: true }).click();
  await expect(page.getByLabel("대표 보호자 정보")).toContainText("어머니");
  await expect(page.getByLabel("대표 보호자 정보")).toContainText("010-0000-5678");
  await expect(page.getByLabel("대표 보호자 정보")).toContainText("문자 우선");
  await page.getByRole("button", { name: "보호자 정보 수정", exact: true }).click();
  await page.getByLabel("보호자 1 전화번호").fill("010-0000-5679");
  await page.getByRole("button", { name: "변경 내용 확인", exact: true }).click();
  await page.getByRole("button", { name: "변경 사항 저장", exact: true }).click();
  expect(mock.getStudentMutations()).toContainEqual(expect.objectContaining({ path: "/api/v1/students/4/guardians", body: expect.objectContaining({ guardians: expect.arrayContaining([expect.objectContaining({ guardianId: 41, name: "김보호", phone: "010-0000-5679" })]) }) }));
  await expect(page.getByLabel("학생 피드백 학기")).toBeVisible();
  await page.getByLabel("문자 수신 보호자").getByRole("button", { name: /아버지/ }).click();
  await page.getByRole("button", { name: "문자로 전송" }).click();
  await expect.poll(() => mock.getFeedbackMutations()).toContainEqual(expect.objectContaining({ version: 1, guardianRelationId: 32 }));
  await expect(page.getByText("보호자와 다음 학기 과정을 상담했습니다.")).toBeVisible();
});

test("학생 등록 후에도 보호자를 추가하고 기존 관계를 삭제한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("button", { name: "보호자 연락", exact: true }).click();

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
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("button", { name: "보호자 연락", exact: true }).click();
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
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("button", { name: "보호자 연락", exact: true }).click();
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

test("강사 피드백 업무 집계는 종료된 수강의 REQUIRED phase를 제외한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { includeHistoricalFeedback: true });
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("tab", { name: /담당 학생 피드백/ }).click();
  await page.getByLabel("피드백 학기").selectOption("100");
  await page.getByRole("button", { name: "학기 중" }).click();
  await expect(page.getByText("0/0건 전송 완료")).toBeVisible();
  await expect(page.getByRole("button", { name: /샘플학생01.*Python B2/ })).toHaveCount(0);
  // 남은 피드백이 없으면 숫자 배지 없이 탭 이름만 남는다.
  await expect(page.getByRole("tab", { name: "담당 학생 피드백", exact: true })).toBeVisible();
});

test("강사 피드백 컨트롤은 데스크톱의 좁은 보조 패널에서도 잘리지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { manyFeedbackTargets: true });
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("tab", { name: /담당 학생 피드백/ }).click();

  const panel = page.getByRole("tabpanel", { name: /담당 학생 피드백/ });
  const phaseGroup = panel.getByRole("group", { name: "피드백 시기" });
  const [panelBox, phaseBox] = await Promise.all([panel.boundingBox(), phaseGroup.boundingBox()]);
  expect(panelBox).not.toBeNull();
  expect(phaseBox).not.toBeNull();
  expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(phaseBox!.x).toBeGreaterThanOrEqual(panelBox!.x);
  expect(phaseBox!.x + phaseBox!.width).toBeLessThanOrEqual(panelBox!.x + panelBox!.width);
});

test("강사 피드백은 태블릿에서 공용 컨트롤과 전체 담당 학생을 제공한다", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { manyFeedbackTargets: true });
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("tab", { name: /담당 학생 피드백/ }).click();

  const panel = page.getByRole("tabpanel", { name: /담당 학생 피드백/ });
  await expect(panel.getByLabel("피드백 학기")).toHaveValue("101");
  await expect(panel.getByRole("group", { name: "피드백 시기" }).getByRole("button", { name: "학기 초" })).toHaveAttribute("aria-pressed", "true");
  await expect(panel.getByRole("progressbar", { name: "피드백 0% 전송 완료" })).toHaveAttribute("aria-valuenow", "0");

  const targets = panel.getByLabel("담당 학생 피드백 대상").getByRole("button");
  await expect(targets).toHaveCount(12);
  await targets.last().scrollIntoViewIfNeeded();
  await expect(targets.last()).toContainText("담당학생12");
  await expect(targets.last()).toContainText("Python 프로젝트와 데이터 분석 심화 과정");
});

test("강사 피드백은 좁은 화면과 키보드 탭 이동에서 가로 넘침 없이 유지된다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { manyFeedbackTargets: true });
  await page.goto("/");
  await loginAs(page, "Young 강사");

  const recordsTab = page.getByRole("tab", { name: /확인할 기록/ });
  const feedbackTab = page.getByRole("tab", { name: /담당 학생 피드백/ });
  await recordsTab.focus();
  await recordsTab.press("ArrowRight");
  await expect(feedbackTab).toBeFocused();
  await expect(feedbackTab).toHaveAttribute("aria-selected", "true");

  const panel = page.getByRole("tabpanel", { name: /담당 학생 피드백/ });
  const panelBox = await panel.boundingBox();
  expect(panelBox).not.toBeNull();
  expect(panelBox!.x).toBeGreaterThanOrEqual(0);
  expect(panelBox!.x + panelBox!.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(panel.getByLabel("담당 학생 피드백 대상").getByRole("button")).toHaveCount(12);
});

test("강사는 학기와 과정이 분리된 피드백을 서버 확정 뒤 임시저장한다", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/"); await loginAs(page, "Young 강사");
  await page.getByRole("tab", { name: /담당 학생 피드백/ }).click();
  await expect(page.getByLabel("피드백 학기")).toHaveValue("101");
  await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
  const dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" });
  const dialogBox = await dialog.boundingBox();
  expect(dialogBox).not.toBeNull(); expect(dialogBox!.x).toBeGreaterThanOrEqual(0); expect(dialogBox!.x + dialogBox!.width).toBeLessThanOrEqual(768); expect(dialogBox!.height).toBeLessThanOrEqual(1024);
  await expect(dialog).toContainText("2026 가을학기"); await expect(dialog).toContainText("Young");
  await dialog.getByLabel("피드백 내용").fill("초반 적응이 안정적이며 다음 수업에서는 반복문을 확장합니다.");
  await dialog.getByRole("button", { name: "임시저장" }).click();
  await expect(page.getByText("샘플학생01 학기 초 피드백을 임시저장했습니다.")).toBeVisible();
  expect(mock.getFeedbackMutations()[0]).toEqual({ body: "초반 적응이 안정적이며 다음 수업에서는 반복문을 확장합니다.", version: 1 });
});

test("피드백 version 충돌은 최신 서버 내용을 보여주고 작성 중 내용을 성공으로 닫지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { feedbackConflictOnce: true });
  await page.goto("/"); await loginAs(page, "Young 강사"); await page.getByRole("tab", { name: /담당 학생 피드백/ }).click();
  await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
  const dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" });
  await dialog.getByLabel("피드백 내용").fill("내가 작성 중인 내용"); await dialog.getByRole("button", { name: "임시저장" }).click();
  await expect(dialog.getByRole("alert")).toContainText("서버에 더 최신 내용이 있습니다.");
  await expect(dialog.getByText("다른 강사가 먼저 저장한 최신 내용입니다.")).toBeVisible();
  await dialog.getByRole("button", { name: "최신 내용 불러오기" }).click();
  await expect(dialog.getByLabel("피드백 내용")).toHaveValue("다른 강사가 먼저 저장한 최신 내용입니다.");
  await expect(page.getByText(/피드백을 임시저장했습니다/)).toHaveCount(0);
});

test("전송 UNKNOWN은 성공으로 표시하지 않고 모달에서 확인 필요 상태를 유지한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { feedbackDeliveryStatus: "UNKNOWN" });
  await page.goto("/"); await loginAs(page, "Young 강사"); await page.getByRole("tab", { name: /담당 학생 피드백/ }).click();
  await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
  let dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" }); await dialog.getByRole("button", { name: "보호자에게 전송" }).click();
  await expect(dialog.getByText(/전송 결과를 확인할 수 없습니다/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "보호자에게 전송" })).toBeDisabled();
  await dialog.getByRole("button", { name: "닫기" }).click(); await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
  dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" }); await expect(dialog.getByText(/전송 결과를 확인할 수 없습니다/)).toBeVisible(); await expect(dialog.getByRole("button", { name: "보호자에게 전송" })).toBeDisabled();
  await expect(page.getByText(/보호자에게 전송했습니다/)).toHaveCount(0);
});

test("피드백 draft 검증 오류는 모달 안에서 알리고 내용을 유지해 재시도한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { feedbackDraftFailureOnce: 422 });
  await page.goto("/"); await loginAs(page, "Young 강사"); await page.getByRole("tab", { name: /담당 학생 피드백/ }).click(); await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
  const dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" }); await dialog.getByLabel("피드백 내용").fill("재시도할 내용"); await dialog.getByRole("button", { name: "임시저장" }).click();
  await expect(dialog.getByRole("alert")).toContainText("입력한 내용을 저장하지 못했습니다"); await expect(dialog.getByLabel("피드백 내용")).toHaveValue("재시도할 내용");
  await dialog.getByRole("button", { name: "임시저장" }).click(); await expect(page.getByText(/피드백을 임시저장했습니다/)).toBeVisible();
});

test("피드백 draft 403은 세션 만료로 숨기지 않고 모달에서 권한 오류와 재시도를 제공한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { feedbackDraftFailureOnce: 403 });
  await page.goto("/"); await loginAs(page, "Young 강사"); await page.getByRole("tab", { name: /담당 학생 피드백/ }).click(); await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
  const dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" }); await dialog.getByLabel("피드백 내용").fill("권한 확인 뒤 재시도할 내용"); await dialog.getByRole("button", { name: "임시저장" }).click();
  await expect(dialog.getByRole("alert")).toContainText("이 피드백을 저장할 권한이 없습니다"); await expect(page.getByRole("heading", { name: "로그인" })).toHaveCount(0); await expect(dialog.getByRole("button", { name: "임시저장" })).toBeEnabled();
  await dialog.getByLabel("피드백 내용").fill("수정한 피드백");
  await expect(dialog.getByRole("alert")).toContainText("이 피드백을 저장할 권한이 없습니다");
  await dialog.getByRole("button", { name: "임시저장" }).click(); await expect(page.getByText(/피드백을 임시저장했습니다/)).toBeVisible();
});

test("피드백 전송 네트워크 오류는 모달 안에서 알리고 다시 전송할 수 있다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { feedbackSendNetworkFailureOnce: true });
  await page.goto("/"); await loginAs(page, "Young 강사"); await page.getByRole("tab", { name: /담당 학생 피드백/ }).click(); await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
  const dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" }); await dialog.getByRole("button", { name: "보호자에게 전송" }).click();
  await expect(dialog.getByRole("alert")).toContainText("네트워크 문제로 전송하지 못했습니다"); await expect(dialog.getByRole("button", { name: "보호자에게 전송" })).toBeEnabled();
  await dialog.getByRole("button", { name: "보호자에게 전송" }).click(); await expect(page.getByText(/피드백을 보호자에게 전송했습니다/)).toBeVisible();
  await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click(); await expect(page.getByRole("dialog", { name: "샘플학생01 학기 초" }).getByRole("button", { name: "보호자에게 전송" })).toBeDisabled();
});

test("FAILED 재시도 가능 상태는 재오픈 후에만 다시 전송할 수 있다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { feedbackDeliveryStatuses: ["FAILED", "SENT"] });
  await page.goto("/"); await loginAs(page, "Young 강사"); await page.getByRole("tab", { name: /담당 학생 피드백/ }).click(); await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
  let dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" }); await dialog.getByRole("button", { name: "보호자에게 전송" }).click(); await expect(dialog.getByText("전송에 실패했습니다. 다시 시도할 수 있습니다.")).toBeVisible();
  await dialog.getByRole("button", { name: "닫기" }).click(); await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click(); dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" }); await expect(dialog.getByRole("button", { name: "전송 다시 시도" })).toBeEnabled();
  await dialog.getByRole("button", { name: "전송 다시 시도" }).click(); await expect(page.getByText(/피드백을 보호자에게 전송했습니다/)).toBeVisible();
});

test("전송 PENDING은 모달을 다시 열어도 중복 전송을 막는다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { feedbackDeliveryStatus: "PENDING" });
  await page.goto("/"); await loginAs(page, "Young 강사"); await page.getByRole("tab", { name: /담당 학생 피드백/ }).click(); await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
  let dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" }); await dialog.getByRole("button", { name: "보호자에게 전송" }).click(); await expect(dialog.getByText(/전송을 처리하고 있습니다/)).toBeVisible();
  await dialog.getByRole("button", { name: "닫기" }).click(); await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click(); dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" }); await expect(dialog.getByText(/전송을 처리하고 있습니다/)).toBeVisible(); await expect(dialog.getByRole("button", { name: "보호자에게 전송" })).toBeDisabled();
  await expect(page.getByText(/전송을 처리하고 있습니다/).last()).toBeVisible(); await expect(dialog).toBeVisible(); await expect(dialog.getByRole("button", { name: "보호자에게 전송" })).toBeDisabled();
});

for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) test(`${width}px 대표 보호자 수신처가 없으면 강사에게 데스크 등록 요청과 저장 여부를 안내한다`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height });
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { feedbackRecipientMissingOnce: true });
  await page.goto("/"); await loginAs(page, "Young 강사"); await page.getByRole("tab", { name: /담당 학생 피드백/ }).click(); await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
  if (width === 768) await page.getByLabel("피드백 내용").fill("전송 전에 새로 저장할 내용");
  const dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" }); await dialog.getByRole("button", { name: "보호자에게 전송" }).click();
  await expect(dialog.getByText(/데스크에 등록을 요청한 뒤 다시 전송해 주세요. 작성한 내용은 저장돼 있어요./)).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath(`feedback-${width}.png`) });
  await dialog.getByLabel("피드백 내용").fill("새로운 피드백");
  await expect(dialog.getByText(/데스크에 등록을 요청한 뒤 다시 전송해 주세요/)).toBeVisible();
  await expect(dialog.getByText(/작성한 내용은 저장돼 있어요/)).toHaveCount(0);
});

for (const deliveryStatus of ["FAILED", "UNKNOWN"] as const) {
  test(`v3 ${deliveryStatus} 뒤 본문을 저장한 v4에는 이전 전송 상태를 표시하지 않는다`, async ({ page }) => {
    await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { initialFeedbackVersion: 3, feedbackDeliveryStatuses: [deliveryStatus, "SENT"] });
    await page.goto("/"); await loginAs(page, "Young 강사"); await page.getByRole("tab", { name: /담당 학생 피드백/ }).click(); await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
    let dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" }); await dialog.getByRole("button", { name: "보호자에게 전송" }).click();
    await expect(dialog.getByText(deliveryStatus === "FAILED" ? /전송에 실패했습니다/ : /전송 결과를 확인할 수 없습니다/)).toBeVisible();
    await dialog.getByLabel("피드백 내용").fill(`${deliveryStatus} 뒤 수정한 새 본문`); await dialog.getByRole("button", { name: "임시저장" }).click();
    await expect(page.getByText(/피드백을 임시저장했습니다/)).toBeVisible(); await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click(); dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" });
    await expect(dialog.getByText(/전송에 실패했습니다|전송 결과를 확인할 수 없습니다/)).toHaveCount(0); await expect(dialog.getByRole("button", { name: "보호자에게 전송" })).toBeEnabled();
    await dialog.getByRole("button", { name: "보호자에게 전송" }).click(); await expect(page.getByText(/피드백을 보호자에게 전송했습니다/)).toBeVisible();
    expect(mock.getFeedbackMutations()).toEqual([{ version: 3 }, { body: `${deliveryStatus} 뒤 수정한 새 본문`, version: 3 }, { version: 4 }]);
  });
}

test("v3 PENDING 중 저장한 v4는 지연된 v3 결과에 되돌아가지 않고 새 전송이 가능하다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { initialFeedbackVersion: 3, feedbackSendDelaysMs: [800, 0], feedbackDeliveryStatuses: ["UNKNOWN", "SENT"] });
  await page.goto("/"); await loginAs(page, "Young 강사"); await page.getByRole("tab", { name: /담당 학생 피드백/ }).click(); await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
  let dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" }); await dialog.getByRole("button", { name: "보호자에게 전송" }).click(); await expect(dialog.getByText(/전송을 처리하고 있습니다/)).toBeVisible();
  await dialog.getByLabel("피드백 내용").fill("PENDING 중 저장한 v4 본문"); await dialog.getByRole("button", { name: "임시저장" }).click(); await expect(page.getByText(/피드백을 임시저장했습니다/)).toBeVisible();
  await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click(); dialog = page.getByRole("dialog", { name: "샘플학생01 학기 초" }); await expect(dialog.getByText(/전송을 처리하고 있습니다/)).toHaveCount(0); await expect(dialog.getByLabel("피드백 내용")).toHaveValue("PENDING 중 저장한 v4 본문");
  await expect(dialog.getByRole("button", { name: "보호자에게 전송" })).toBeEnabled({ timeout: 3_000 }); await dialog.getByRole("button", { name: "보호자에게 전송" }).click(); await expect(page.getByText(/피드백을 보호자에게 전송했습니다/)).toBeVisible({ timeout: 10_000 });
  expect(mock.getFeedbackMutations()).toEqual([{ version: 3 }, { body: "PENDING 중 저장한 v4 본문", version: 3 }, { version: 4 }]);
});

for (const width of [390, 1280]) test(`학생 상세의 빈 문자 내역과 수신자를 확인한다 (${width})`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.route(/\/api\/v1\/feedback(\/deliveries)?\?/, route =>
    route.fulfill({ json: { items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 } }));
  await page.goto("/students?student=4");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "보호자 연락", exact: true }).click();
  const history = page.getByLabel("문자 발송 내역");
  await expect(history).toContainText("이 학기에 저장하거나 전송한 문자가 없습니다.");
  await expect(page.getByLabel("문자 수신 보호자").locator('[aria-current="true"]')).toHaveCount(1);
  await expect(page.locator("main")).not.toContainText(/김보호|이보호/);
  await history.evaluate(node => node.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: info.outputPath("student-feedback.png") });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});
