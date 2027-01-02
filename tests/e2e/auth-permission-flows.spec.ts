import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

test("새로고침하면 회전한 refresh token으로 원래 화면의 세션을 복원한다", async ({ page }) => {
  const auth = await installAuthMock(page);
  await page.goto("/schedule");
  await loginAs(page, "Young 강사");
  await expect(page).toHaveURL(/\/schedule$/);

  await page.reload();

  await expect(page).toHaveURL(/\/schedule$/);
  await expect(page.getByRole("button", { name: "내 시간표", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(auth.getRefreshCalls()).toBe(1);
});

test("잘못된 로그인은 세션 만료와 다른 안내를 표시한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { rejectLogin: true });
  await page.goto("/");
  await page.getByLabel("아이디", { exact: true }).fill("young");
  await page.getByLabel("비밀번호", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "로그인", exact: true }).click();

  await expect(page.getByRole("alert")).toHaveText("아이디 또는 비밀번호를 확인해 주세요.");
  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
});

test("잠긴 계정은 로그인 화면에서 잠금 해제 방법을 안내한다", async ({ page }) => {
  await page.route("**/v1/auth/login", (route) => route.fulfill({
    status: 401, json: { code: "ACCOUNT_LOCKED", message: "untrusted error" },
  }));
  await page.goto("/");
  await page.getByLabel("아이디", { exact: true }).fill("young");
  await page.getByLabel("비밀번호", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "로그인", exact: true }).click();

  await expect(page.getByRole("alert")).toHaveText("계정이 잠겼습니다. 학원에 잠금 해제를 요청해 주세요.");
  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await expect(page.getByRole("alert")).toBeInViewport({ ratio: 1 });
  }
});

test("저장된 refresh가 만료되면 원래 화면 대신 세션 만료 안내를 표시한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { rejectRefresh: true });
  await page.addInitScript(() => window.sessionStorage.setItem("campus-os.session.refresh-token", "refresh-young-old"));
  await page.goto("/schedule");

  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText("로그인 시간이 만료되었습니다. 다시 로그인해 주세요.");
});

test("현재 계정 확인의 403은 만료가 아닌 권한 확인 안내를 표시한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { rejectMeForbidden: true });
  await page.goto("/");
  await loginAs(page, "Young 강사", { expectAuthenticatedPage: false });

  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText("계정 권한을 확인할 수 없습니다. 캠퍼스 관리자에게 문의해 주세요.");
});

test("서버 capability가 없는 강사는 출결 직접 URL에서 기본 화면으로 돌아간다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: [] });
  await page.goto("/attendance");
  await loginAs(page, "Young 강사");

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "강사 홈" })).toBeVisible();
  await expect(page.getByText("이 계정에는 해당 화면을 볼 권한이 없습니다.")).toBeVisible();
});

test("403 뒤 현재 계정을 재검증해 회수된 학생 권한과 메뉴를 즉시 제거한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { capabilities: ["STUDENT_RECORDS"] });
  await page.goto("/students");
  await loginAs(page, "Young 강사");
  await expect(page.getByRole("row", { name: /샘플학생01/ })).toBeVisible();
  mock.setAccountCapabilities([]);

  await page.getByRole("row", { name: /샘플학생01/ }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("link", { name: "학생 관리", exact: true })).toHaveCount(0);
});

test("창으로 돌아오면 현재 계정을 재검증해 새로 부여된 학생 권한을 표시한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { capabilities: [] });
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await expect(page.getByRole("link", { name: "학생 관리", exact: true })).toHaveCount(0);
  mock.setAccountCapabilities(["STUDENT_RECORDS"]);

  await page.evaluate(() => window.dispatchEvent(new Event("focus")));

  await expect(page.getByRole("link", { name: "학생 관리", exact: true })).toBeVisible();
});

test("결제 메뉴는 숨기고 관리자 직접 URL의 준비 상태 안내는 유지한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "관리자");

  const navigation = page.getByLabel("주 메뉴");
  await expect(navigation.getByText("학생·상담", { exact: true })).toBeVisible();
  await expect(navigation.getByText("학습 관리", { exact: true })).toBeVisible();
  await expect(navigation.getByRole("link", { name: "학생 관리", exact: true })).toBeVisible();
  await expect(navigation.getByRole("link", { name: "결제 관리", exact: true })).toHaveCount(0);
  await page.goto("/payments");
  await navigation.getByRole("link", { name: "학생 관리", exact: true }).waitFor();

  await expect(page).toHaveURL(/\/payments$/);
  await expect(page.getByRole("heading", { level: 2, name: "결제 연동 준비 중" })).toBeVisible();
  await expect(page.getByText(/결제 데이터 기준이 확정되기 전까지/)).toBeVisible();
});

test("권한 없는 직원은 직원 범위 대시보드와 운영기록 학생 후보만 조회한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/");
  await loginWithCredentials(page, "staff");

  await expect(page.getByLabel("2026-08-25 운영 현황")).toBeVisible();
  await expect(page.getByRole("heading", { name: "오늘 공유된 내용" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "공지사항" })).toBeVisible();
  await expect.poll(() => mock.getOperationStudentCandidateCalls()).toBeGreaterThan(0);
});

test("로그아웃은 refresh 세션을 제거해 새로고침 후에도 로그인 화면을 유지한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: /Young/ }).last().click();
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "로그인" })).toBeVisible();
});

test("학생 계정은 다른 학생 fixture 대신 본인 대시보드 API를 본다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/");
  await loginAs(page, "샘플학생01");

  await expect(page.getByRole("heading", { name: "내 커리큘럼" })).toBeVisible();
  await expect(page.getByRole("link", { name: "교안/자료", exact: true })).toBeVisible();
  const currentCourse = page.getByRole("list", { name: "학습 위치" }).locator("[aria-current=step]");
  await expect(currentCourse).toHaveText(/Python AI Studio 1/);
  await expect(page.getByText("보강 예정 · 2026-08-29", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(currentCourse).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "커리큘럼 전체 보기" }).click();
  await expect(page).toHaveURL(/\/progress$/);
  expect(mock.getScheduleCalls()).toBe(0);
});

test("학생은 교안 목록에서 본인 공개 자료의 진도를 확인한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page);
  await page.goto("/lessons");
  await loginAs(page, "샘플학생01");

  await expect(page).toHaveURL(/\/lessons$/);
  const notStarted = page.getByRole("region", { name: "시작 전" });
  await notStarted.waitFor();
  await expect(notStarted.getByRole("button", { name: /파이썬 기초 학습 순서/ })).toContainText("1챕터 · 4쪽");
});

test("학생은 자격증 소개와 본인 준비 상태만 확인한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page);
  await page.goto("/");
  await loginAs(page, "샘플학생01");

  await page.getByRole("link", { name: "자격증·대회", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "자격증·대회" })).toBeVisible();
  await expect(page.getByText("준비할 수 있는 자격증과 나의 준비·취득 현황을 확인하세요.", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "COS 3급" })).toBeVisible();
  await expect(page.getByText("준비 중", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("겨울 시험 준비", { exact: true })).toHaveCount(0);
  await expect(page.getByText("CERT-1", { exact: true })).toHaveCount(0);
});
test("학생은 일반 문장과 Python 코드 타자를 정확도와 함께 연습한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "샘플학생01");
  await page.getByRole("link", { name: "타자 연습", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: "타자 연습" })).toBeVisible();
  await expect(page.getByText(/강조된 키를 따라 입력하세요/)).toBeVisible();
  const metrics = page.getByLabel("현재 타자 기록");
  await expect(metrics.getByText("최고 속도", { exact: true })).toHaveCount(0);
  await expect(metrics.getByText("—", { exact: true })).toHaveCount(2);
  await expect(metrics.getByText("현재 속도", { exact: true })).toBeVisible();
  await expect(metrics.getByText("평균 속도", { exact: true })).toHaveCount(0);
  await expect(metrics.getByText("정확도", { exact: true })).toBeVisible();
  await expect(page.getByLabel("가상 키보드")).toBeVisible();
  await expect(page.getByLabel("다음 키 손가락 그림")).toHaveCount(0);
  await page.getByRole("button", { name: "코딩 타자" }).click();
  await expect(page.getByText("키보드의 강조 위치를 확인하세요", { exact: true })).toBeVisible();
  const input = page.getByLabel("코드를 그대로 입력하세요");
  await input.fill("for number in range(1, 6):\n    print(number)");
  await expect(page.getByText("100%", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "다음 문장" })).toBeEnabled();
  await input.press("Enter");
  await expect(page.getByLabel("연습 문장")).toContainText("def greet(name):");
  await expect(input).toHaveValue("");
});

test("학생은 대회별 공식 일정과 준비 체크리스트를 확인한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "샘플학생01");
  await page.getByRole("link", { name: "자격증·대회", exact: true }).click();
  await page.getByRole("navigation", { name: "자격증·대회 보기" }).getByRole("link", { name: "대회 참가", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: "자격증·대회" })).toBeVisible();
  await expect(page.getByText(/접수 전에는 공식 공지를 다시 확인해야 합니다/)).toBeVisible();
  await expect(page.getByText("참가 접수 · 2026년 8월 10일(월) 오후 6:00까지", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("KOI 준비반", { exact: true })).toHaveCount(0);
  await page.getByRole("navigation", { name: "대회 선택" }).getByRole("button").filter({ hasText: "NYPC" }).click();
  await expect(page.getByRole("heading", { name: "NYPC", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /공식 일정 확인/ })).toHaveAttribute("href", "https://new.nypc.co.kr/ko/");
});

test("관리자는 대회 초안을 편집하고 학생에게 게시한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "관리자");
  await page.getByRole("link", { name: "자격증·대회", exact: true }).click();
  await page.getByRole("navigation", { name: "자격증·대회 보기" }).getByRole("link", { name: "대회 참가", exact: true }).click();

  await expect(page.getByText(/공식 출처에서 수집한 내용을 검토해 게시합니다/)).toBeVisible();
  await page.getByRole("navigation", { name: "대회 선택" }).getByRole("button").filter({ hasText: "KOI 준비반" }).click();
  await page.getByRole("button", { name: /대회 수정$/ }).click();
  await page.getByLabel("요약").fill("공식 공고를 검토해 학생에게 안내하는 알고리즘 대회");
  await page.getByRole("button", { name: "수정 내용 저장" }).click();

  await expect(page.getByText("대회 정보를 저장했습니다.")).toBeVisible();
  await expect(page.getByRole("article").getByText("공식 공고를 검토해 학생에게 안내하는 알고리즘 대회", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "학생에게 게시" }).click();
  await expect(page.getByText("대회 정보를 게시했습니다.")).toBeVisible();
  await expect(page.getByText("게시", { exact: true }).first()).toBeVisible();
});

test("관리자는 선택한 대회를 확인 후 삭제한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "관리자");
  await page.getByRole("link", { name: "자격증·대회", exact: true }).click();
  await page.getByRole("navigation", { name: "자격증·대회 보기" }).getByRole("link", { name: "대회 참가", exact: true }).click();
  await page.getByRole("navigation", { name: "대회 선택" }).getByRole("button").filter({ hasText: "KOI 준비반" }).click();

  await page.getByRole("button", { name: /대회 더보기$/ }).click();
  await page.getByRole("button", { name: "삭제", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "대회 삭제 확인" });
  await expect(dialog).toContainText("KOI 준비반");
  await expect(dialog).toContainText("되돌릴 수 없습니다");
  await dialog.getByRole("button", { name: "대회 삭제" }).click();

  await expect(page.getByText("대회 정보를 삭제했습니다.")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "대회 선택" }).getByRole("button").filter({ hasText: "KOI 준비반" })).toHaveCount(0);
});

test("대회 삭제가 충돌하면 확인 화면과 선택한 대회를 유지한다", async ({ page }) => {
  await installAuthMock(page, { contestDeleteStatusOnce: 409 });
  await page.goto("/");
  await loginAs(page, "관리자");
  await page.getByRole("link", { name: "자격증·대회", exact: true }).click();
  await page.getByRole("navigation", { name: "자격증·대회 보기" }).getByRole("link", { name: "대회 참가", exact: true }).click();
  await page.getByRole("navigation", { name: "대회 선택" }).getByRole("button").filter({ hasText: "KOI 준비반" }).click();
  await page.getByRole("button", { name: /대회 더보기$/ }).click();
  await page.getByRole("button", { name: "삭제", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: "대회 삭제 확인" });
  await dialog.getByRole("button", { name: "대회 삭제" }).click();

  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("삭제하지 못했습니다");
  await expect(page.getByRole("heading", { name: "KOI 준비반", exact: true })).toBeVisible();
});

test("관리자는 누락 항목을 안내받고 새 대회 초안을 실제 목록에 추가한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "관리자");
  await page.getByRole("link", { name: "자격증·대회", exact: true }).click();
  await page.getByRole("navigation", { name: "자격증·대회 보기" }).getByRole("link", { name: "대회 참가", exact: true }).click();
  await page.getByRole("button", { name: "새 대회" }).click();

  const saveButton = page.getByRole("button", { name: "초안 저장" });
  await expect(saveButton).toBeEnabled();
  await saveButton.click();
  await expect(page.getByRole("alert")).toContainText("대회명, 주최, 요약과 추천 대상을 모두 입력해 주세요.");

  await page.getByLabel("대회명").fill("서울 청소년 코딩대회");
  await page.getByLabel("주최").fill("서울특별시");
  await page.getByLabel("요약").fill("청소년이 프로젝트로 문제 해결 역량을 겨루는 대회");
  await page.getByLabel("추천 대상").fill("Python 프로젝트를 완성한 학생");
  await page.getByLabel("공식 URL").fill("https://example.com/contest");
  await page.getByLabel("주요 일정과 절차").fill("10월 1일까지 접수\n10월 20일 본선");
  await page.getByLabel("준비 체크리스트").fill("참가 자격 확인\n프로젝트 점검");
  await saveButton.click();

  await expect(page.getByText("대회 초안을 만들었습니다.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "서울 청소년 코딩대회", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "대회 선택" }).getByRole("button").filter({ hasText: "서울 청소년 코딩대회" })).toBeVisible();
});

test("대회 생성 API가 거절되면 입력 폼과 오류 안내를 유지한다", async ({ page }) => {
  await installAuthMock(page, { contestCreateStatusOnce: 422 });
  await page.goto("/");
  await loginAs(page, "관리자");
  await page.getByRole("link", { name: "자격증·대회", exact: true }).click();
  await page.getByRole("navigation", { name: "자격증·대회 보기" }).getByRole("link", { name: "대회 참가", exact: true }).click();
  await page.getByRole("button", { name: "새 대회" }).click();
  await page.getByLabel("대회명").fill("저장 실패 확인 대회");
  await page.getByLabel("주최").fill("테스트 주최");
  await page.getByLabel("요약").fill("서버 오류 시 입력을 유지합니다.");
  await page.getByLabel("추천 대상").fill("대회 참가 학생");
  await page.getByLabel("공식 URL").fill("https://example.com/failure");
  await page.getByLabel("주요 일정과 절차").fill("접수 일정 확인");
  await page.getByLabel("준비 체크리스트").fill("참가 자격 확인");
  await page.getByRole("button", { name: "초안 저장" }).click();

  await expect(page.getByRole("alert")).toContainText("입력한 내용을 확인해 주세요.");
  await expect(page.getByRole("heading", { name: "새 대회 작성 중" })).toBeVisible();
  await expect(page.getByLabel("대회명")).toHaveValue("저장 실패 확인 대회");
});

test("관리자는 공식 출처에서 가져온 일정과 정보를 검토한 뒤 게시한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "관리자");
  await page.getByRole("link", { name: "자격증·대회", exact: true }).click();
  await page.getByRole("navigation", { name: "자격증·대회 보기" }).getByRole("link", { name: "대회 참가", exact: true }).click();
  await page.getByRole("tab", { name: /수집 정보/ }).click();

  await expect(page.getByRole("heading", { name: "수집 정보 검토" })).toBeVisible();
  await expect(page.getByText("NYPC 공식 공지")).toBeVisible();
  await expect(page.getByText("new.nypc.co.kr", { exact: true })).toBeVisible();
  await expect(page.getByText("nypc-v1", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "수집 정보 선택" }).getByRole("button", { name: /NYPC 2026/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "수집 정보 선택" })).toContainText("참가 접수 · 2026년 8월 10일(월) 오후 6:00까지");
  await expect(page.getByRole("navigation", { name: "수집 정보 선택" })).toContainText("수집 시각 2026년 8월 26일(수) 오전 10:00");
  await expect(page.getByText("2026년 청소년 프로그래밍 대회 공식 공고", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "가져온 일정" })).toBeVisible();
  await expect(page.getByText("참가 접수 · 2026년 8월 10일(월) 오후 6:00까지", { exact: true }).last()).toBeVisible();
  await page.getByLabel("정보 반영 대상").selectOption("");
  await expect(page.getByRole("heading", { name: "가져온 정보" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "기존 정보와 비교" })).toHaveCount(0);
  await page.getByLabel("정보 반영 대상").selectOption("1401");
  await expect(page.getByRole("heading", { name: "기존 정보와 비교" })).toBeVisible();

  await page.getByRole("button", { name: "가져온 정보 수정" }).click();
  const reviewedSummary = "운영자가 공식 원문을 확인한 2026년 대회 공고";
  await page.getByLabel("가져온 요약").fill(reviewedSummary);
  await page.getByRole("button", { name: "수정 내용 저장" }).click();
  await expect(page.getByText("가져온 정보를 수정했습니다.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: reviewedSummary })).toContainText("요약");
  await page.getByRole("button", { name: "선택 대회에 반영" }).click();
  await expect(page.getByText("가져온 대회 정보를 게시했습니다.")).toBeVisible();
  await expect(page.getByText("게시됨", { exact: true })).toBeVisible();
});

test("관리자는 고정된 KOI 공식 출처를 연결하고 바로 수집한다", async ({ page }) => {
  await page.goto("/");
  await loginAs(page, "관리자");
  await page.getByRole("link", { name: "자격증·대회", exact: true }).click();
  await page.getByRole("navigation", { name: "자격증·대회 보기" }).getByRole("link", { name: "대회 참가", exact: true }).click();
  await page.getByRole("tab", { name: /수집 정보/ }).click();

  await page.getByRole("button", { name: "KOI 출처 연결 및 수집" }).click();

  await expect(page.getByText("KOI 공식 출처를 연결하고 수집했습니다.")).toBeVisible();
  await expect(page.getByText("KOI 공식 공지", { exact: true })).toBeVisible();
  await expect(page.getByText("koi.or.kr", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "KOI 출처 연결 및 수집" })).toHaveCount(0);
});

test("KOI 출처 연결이 충돌하면 안내를 유지하고 다시 시도할 수 있다", async ({ page }) => {
  await installAuthMock(page, { contestSourceCreateStatusOnce: 409 });
  await page.goto("/");
  await loginAs(page, "관리자");
  await page.getByRole("link", { name: "자격증·대회", exact: true }).click();
  await page.getByRole("navigation", { name: "자격증·대회 보기" }).getByRole("link", { name: "대회 참가", exact: true }).click();
  await page.getByRole("tab", { name: /수집 정보/ }).click();

  const connect = page.getByRole("button", { name: "KOI 출처 연결 및 수집" });
  await connect.click();
  await expect(connect.locator("..").getByRole("alert")).toContainText("내용이 바뀌었거나 이미 처리된 작업이에요.");
  await expect(connect).toBeEnabled();
  await connect.click();

  await expect(page.getByText("KOI 공식 출처를 연결하고 수집했습니다.")).toBeVisible();
  await expect(page.getByText("KOI 공식 공지", { exact: true })).toBeVisible();
});

test("관리자는 고정된 NYPC 공식 출처를 연결하고 바로 수집한다", async ({ page }) => {
  const mock = await installAuthMock(page, { emptyContestSources: true });
  await page.goto("/");
  await loginAs(page, "관리자");
  await page.getByRole("link", { name: "자격증·대회", exact: true }).click();
  await page.getByRole("navigation", { name: "자격증·대회 보기" }).getByRole("link", { name: "대회 참가", exact: true }).click();
  await page.getByRole("tab", { name: /수집 정보/ }).click();

  await page.getByRole("button", { name: "NYPC 출처 연결 및 수집" }).click();

  await expect(page.getByText("NYPC 공식 출처를 연결하고 수집했습니다.")).toBeVisible();
  await expect(page.getByText("NYPC 공식 공지", { exact: true })).toBeVisible();
  await expect(page.getByText("new.nypc.co.kr", { exact: true })).toBeVisible();
  expect(mock.getContestSourceMutations()).toEqual([{ name: "NYPC 공식 공지", baseUrl: "https://new.nypc.co.kr/ko/", adapterKey: "nypc", parserVersion: "nypc-v1", active: true }]);
  await expect(page.getByRole("button", { name: "NYPC 출처 연결 및 수집" })).toHaveCount(0);
});

test("관리자는 고정된 한국코드페어 공식 출처를 연결하고 바로 수집한다", async ({ page }) => {
  const mock = await installAuthMock(page, { emptyContestSources: true });
  await page.goto("/");
  await loginAs(page, "관리자");
  await page.getByRole("link", { name: "자격증·대회", exact: true }).click();
  await page.getByRole("navigation", { name: "자격증·대회 보기" }).getByRole("link", { name: "대회 참가", exact: true }).click();
  await page.getByRole("tab", { name: /수집 정보/ }).click();

  await page.getByRole("button", { name: "한국코드페어 출처 연결 및 수집" }).click();

  await expect(page.getByText("한국코드페어 공식 출처를 연결하고 수집했습니다.")).toBeVisible();
  await expect(page.getByText("한국코드페어 공식 공지", { exact: true })).toBeVisible();
  await expect(page.getByText("kcf.or.kr", { exact: true })).toBeVisible();
  expect(mock.getContestSourceMutations()).toEqual([{ name: "한국코드페어 공식 공지", baseUrl: "https://kcf.or.kr/84", adapterKey: "kcf", parserVersion: "kcf-v1", active: true }]);
  await expect(page.getByRole("button", { name: "한국코드페어 출처 연결 및 수집" })).toHaveCount(0);
});
