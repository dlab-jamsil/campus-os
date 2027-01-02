import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

test("관리자는 진단평가 초안을 API로 저장하고 최신 version으로 게시한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/testing");
  await loginAs(page, "관리자");

  await page.getByRole("button", { name: /Python 기초 진단/ }).click();
  await page.getByRole("button", { name: "편집", exact: true }).click();
  await expect(page.getByRole("navigation", { name: "문항 목차" }).getByRole("button", { name: /점수대별 추천 수업/ })).toBeVisible();
  await expect(page.getByText("점수별 추천 단계", { exact: true })).toHaveCount(0);
  const answerChoice = page.getByLabel("보기 1 정답 선택");
  const choiceBox = await answerChoice.boundingBox();
  const choiceLabelBox = await answerChoice.locator("xpath=..").boundingBox();
  expect(choiceBox?.width).toBeLessThanOrEqual(20);
  expect(choiceBox?.height).toBeLessThanOrEqual(20);
  expect(choiceLabelBox?.height).toBeLessThanOrEqual(40);
  await page.getByLabel("보기 2 정답 선택").check();
  await expect(page.getByLabel("보기 2 정답 선택")).toBeChecked();
  await page.getByLabel("테스트명").fill("Python 핵심 개념 진단");
  await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await expect(page.getByText("진단 테스트 초안을 저장했습니다.")).toBeVisible();
  await page.getByRole("button", { name: "게시", exact: true }).click();
  await expect(page.getByText("진단 테스트를 게시했습니다.")).toBeVisible();

  expect(mock.getAssessmentMutations()).toEqual([
    expect.objectContaining({ path: "/api/v1/assessments/1001/draft", method: "PUT", body: expect.objectContaining({ title: "Python 핵심 개념 진단", version: 4, draftVersion: 2 }) }),
    expect.objectContaining({ path: "/api/v1/assessments/1001/publish", method: "POST", body: { assessmentVersionId: 2001, version: 5, draftVersion: 3 } }),
  ]);
});

test("관리자는 실행하지 않은 코드 답안에 수동 점수를 저장한다", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 900 });
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/testing");
  await loginAs(page, "관리자");

  const viewSwitch = page.getByRole("group", { name: "진단 테스트 업무 보기" });
  await expect(viewSwitch.getByRole("button", { name: /테스트 관리/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "테스트 관리", exact: true })).toBeVisible();
  await expect(page.getByText("def add(a, b):", { exact: false })).toHaveCount(0);

  const createButton = page.getByRole("button", { name: "테스트 만들기", exact: true });
  const createButtonBox = await createButton.boundingBox();
  expect(createButtonBox?.height).toBeGreaterThanOrEqual(40);
  expect(createButtonBox?.height).toBeLessThanOrEqual(48);
  expect(createButtonBox?.width).toBeLessThan(180);

  await viewSwitch.getByRole("button", { name: /검토 대기/ }).click();
  await expect(viewSwitch.getByRole("button", { name: /검토 대기/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "응시 검토", exact: true })).toBeVisible();
  await expect(page.getByText("def add(a, b):", { exact: false })).toBeVisible();
  await page.getByLabel("부여 점수").fill("8");
  await page.getByLabel("정오 판정").selectOption("true");
  const reviewButton = page.getByRole("button", { name: "검토 저장", exact: true });
  const reviewButtonBox = await reviewButton.boundingBox();
  expect(reviewButtonBox?.height).toBeLessThanOrEqual(40);
  expect(reviewButtonBox?.width).toBeLessThan(150);
  await reviewButton.click();

  await expect(page.getByText("응시 검토를 완료했습니다.")).toBeVisible();
  expect(mock.getAssessmentMutations()).toEqual([
    { path: "/api/v1/assessments/attempts/4002/answers/3002/review", method: "PUT", body: { awardedPoints: 8, correct: true, version: 3 } },
  ]);
});

test("학생은 시작을 확인하고 답안 전체를 한 번에 제출한 뒤 문항별 결과를 본다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { assessmentSubmitDelayMs: 600 });
  const examRequests: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (["/api/v1/assessments", "/api/v1/assessments/1001", "/api/v1/assessments/1001/attempts"].includes(path)) examRequests.push(path);
  });
  await page.route("**/api/v1/assessments", (route) => route.fulfill({ status: 500, json: {} }));
  await page.goto("/testing");
  await loginAs(page, "샘플학생01");

  await page.getByRole("button", { name: /Python 기초 진단/ }).click();
  const startDialog = page.getByRole("dialog", { name: /Python 기초 진단/ });
  await expect(startDialog).toBeVisible();
  await expect(page).toHaveURL(/\/testing$/);
  await expect(startDialog.getByText("30분", { exact: true })).toBeVisible();
  await expect(startDialog.getByText("2", { exact: true })).toBeVisible();
  expect(examRequests).toEqual([]);
  await startDialog.getByRole("button", { name: "응시 시작", exact: true }).click();
  await expect(page).toHaveURL(/\/testing\/exam\/4001$/);
  expect(examRequests).toEqual(["/api/v1/assessments/1001/attempts", "/api/v1/assessments/1001"]);
  await expect(page.getByRole("complementary", { name: "주 메뉴" })).toHaveCount(0);
  await expect(page.getByText(/남은 시간/)).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.evaluate(() => window.history.back());
  await expect(page).toHaveURL(/\/testing\/exam\/4001$/);
  await page.getByRole("button", { name: /1student/ }).click();
  await page.getByLabel("Python 코드 답안").fill("def add(a, b):\n    return a + b");
  await expect(page.getByText(/서버에 저장/)).toHaveCount(0);
  await page.getByRole("button", { name: "시험 종료", exact: true }).last().evaluate((button) => (button as HTMLButtonElement).click());
  await page.getByRole("dialog", { name: "시험을 종료할까요?" }).getByRole("button", { name: "답안 제출", exact: true }).click();

  await expect(page.getByRole("status", { name: /답안을 제출하고 있습니다/ })).toBeVisible();
  await expect(page).toHaveURL(/\/testing\/results\/4001$/);
  await expect(page.getByRole("heading", { name: "진단 테스트 결과" })).toBeVisible();
  await expect(page.getByText("자동 채점 0/5점")).toBeVisible();
  await expect(page.getByText("코드 1문항(10점) 선생님 검토 중")).toBeVisible();
  await expect(page.getByText("배점 10점")).toBeVisible();
  await expect(page.getByText(/0\/(15|10)점|\d+%/)).toHaveCount(0);
  await expect(page.getByText("오답", { exact: true })).toBeVisible();
  await expect(page.getByText("0/5점", { exact: true })).toBeVisible();
  await expect(page.getByText("검토 중", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("REFERENCE_ONLY_TEACHER_ANSWER", { exact: true })).toHaveCount(0);
  expect(mock.getAssessmentMutations().filter((request) => request.path.endsWith("/submit"))).toEqual([
    expect.objectContaining({ path: "/api/v1/assessments/attempts/4001/submit", body: { version: expect.any(Number), answers: [
      { questionId: 3001, selectedOptionId: 3102, textAnswer: null, codeAnswer: null },
      { questionId: 3002, selectedOptionId: null, textAnswer: null, codeAnswer: "def add(a, b):\n    return a + b" },
    ] } }),
  ]);
});

test("시작 직후 문항 조회가 실패해도 진행 중인 응시를 이어간다", async ({ page }) => {
  await page.route("**/api/v1/assessments/1001", (route) => route.fulfill({ status: 500, json: {} }), { times: 1 });
  await page.goto("/testing");
  await loginAs(page, "샘플학생01");
  await page.getByRole("button", { name: /Python 기초 진단/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "응시 시작" }).click();
  const resume = page.getByRole("button", { name: /응시 중.*Python 기초 진단/ });
  await expect(resume).toBeEnabled();
  await resume.click();
  await expect(page).toHaveURL(/\/testing\/exam\/4001$/);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 예약 평가는 시작 시간에 열리고 이전 서버의 배정도 확인할 수 있다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.clock.install({ time: new Date("2026-11-09T00:00:00Z") });
    await page.route("**/api/v1/assessments/assignments/mine", (route) => route.fulfill({ json: [{
      id: 91, assessmentId: 1001, assessmentTitle: "예약 평가", assessmentDescription: null,
      studentId: 4, status: "ASSIGNED", assignedAt: "2026-11-08T00:00:00Z",
      availableFrom: "2026-11-09T00:01:00Z", dueAt: "2026-11-09T00:02:00Z", durationMinutes: 30,
      attemptId: null, attemptStatus: null, startedAt: null, expiresAt: null, remainingSeconds: 0, version: 0,
    }] }));
    await page.goto("/testing");
    await loginAs(page, "샘플학생01");
    const card = page.getByRole("button", { name: /예약 평가/ });
    await expect(card).toBeDisabled();
    await expect(card).toContainText("시작 전");
    await page.clock.fastForward(60_000);
    await card.click();
    const dialog = page.getByRole("dialog", { name: "예약 평가" });
    await expect(dialog.getByText("30분")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "응시 시작" })).toBeEnabled();
    await expect(dialog.getByText("문항 수")).toHaveCount(0);
    const bounds = await dialog.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width);
    await page.clock.fastForward(60_000);
    await expect(dialog).toHaveCount(0);
    await expect(card).toBeDisabled();
    await expect(card).toContainText("응시 마감");
  });
}

test("관리자는 게시된 진단 테스트를 특정 학생과 응시 기간에 배정한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/testing");
  await loginAs(page, "관리자");

  await page.getByRole("button", { name: /Python 기초 진단/ }).click();
  await page.getByRole("button", { name: "학생 배정", exact: true }).click();
  await page.getByRole("combobox", { name: "응시 학생" }).fill("샘플학생01"); await page.getByRole("combobox", { name: "응시 학생" }).press("Enter");
  await page.getByRole("button", { name: "학생에게 배정", exact: true }).click();

  await expect(page.getByText("Python 기초 진단 테스트를 배정했습니다.")).toBeVisible();
  expect(mock.getAssessmentMutations()).toContainEqual(expect.objectContaining({ path: "/api/v1/assessments/1001/assignments", method: "POST", body: { studentId: 4, availableFrom: null, dueAt: null } }));
});

test("관리자는 전화번호 없이 선택 학생 문자 캠페인을 접수하고 서버 결과를 갱신한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByLabel("제목", { exact: true }).fill("수업 시간 변경 안내");
  await page.getByLabel("발송 내용").fill("오늘 수업은 30분 늦게 시작합니다.");
  await page.getByRole("list", { name: "발송 대상 학생" }).getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "발송 내용 확인", exact: true }).click();
  await page.getByRole("button", { name: "발송 접수", exact: true }).click();

  await expect(page.getByText("문자 캠페인을 접수했습니다.")).toBeVisible();
  await expect(page.getByText("모두 접수됨", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  await page.getByRole("button", { name: "템플릿 추가" }).click();
  await expect(page.getByRole("dialog", { name: "새 템플릿" })).toBeVisible();
  await expect(page.getByText("문자 캠페인을 접수했습니다.")).toHaveCount(0, { timeout: 1000 });
  const requestBody = mock.getMessageMutations()[0].body!;
  expect(requestBody).toMatchObject({ title: "수업 시간 변경 안내", targetType: "STUDENT", content: "오늘 수업은 30분 늦게 시작합니다.", recipients: [{ studentId: 4, guardianRelationId: null }] });
  expect(requestBody).not.toHaveProperty("campusId"); expect(JSON.stringify(requestBody)).not.toContain("phone");
});

test("관리자는 실패 수신자를 명시적으로 재시도하고 템플릿을 만든다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await expect(page.getByRole("heading", { name: "대상 선택" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "문자 작성" })).toBeVisible();
  await page.getByRole("tab", { name: "문자 기록" }).click();
  await page.getByLabel("발송 선택").selectOption("801");
  await page.getByRole("button", { name: "다시 보내기", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "다시 보내기" }).click();
  await expect(page.getByText("실패한 문자 재시도를 접수했습니다.")).toBeVisible();
  await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  await expect(page.getByRole("tabpanel", { name: "템플릿" })).toBeVisible();
  await page.getByRole("button", { name: "템플릿 추가", exact: true }).click();
  const templateNameBox = await page.getByLabel("이름", { exact: true }).boundingBox();
  const templateChannelBox = await page.locator('select[name="templateChannel"]').boundingBox();
  expect(templateNameBox?.height).toBeGreaterThanOrEqual(40);
  expect(templateChannelBox?.height).toBeGreaterThanOrEqual(40);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByLabel("이름", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByLabel("이름", { exact: true }).fill("보강 안내"); await page.getByLabel("문자 내용", { exact: true }).fill("보강 일정을 안내합니다.");
  await page.getByRole("button", { name: "새 템플릿 저장", exact: true }).click();
  await expect(page.getByText("문자 템플릿을 만들었습니다.")).toBeVisible();
  expect(mock.getMessageMutations()).toEqual([
    { path: "/api/v1/messages/deliveries/901/retry", method: "POST", body: null },
    { path: "/api/v1/messages/templates", method: "POST", body: { name: "보강 안내", content: "보강 일정을 안내합니다.", channel: "TEXT" } },
  ]);
});

test("STAFF는 별도 capability 없이 문자 캠페인 화면을 연다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { capabilities: [] });
  await page.goto("/messages"); await loginWithCredentials(page, "staff");
  await expect(page).toHaveURL(/\/messages$/); await expect(page.getByRole("heading", { name: "문자 작성", exact: true })).toBeVisible();
});

test("문자 템플릿 조회가 실패해도 발송 기록은 계속 표시한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { messageTemplateFailure: true });
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "문자 기록" }).click();
  await expect(page.getByLabel("발송 선택")).toContainText("기존 휴강 안내");
  await expect(page.getByRole("alert").first()).toBeVisible();
});
