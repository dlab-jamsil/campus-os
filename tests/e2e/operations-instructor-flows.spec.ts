import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

test("운영기록은 서버 campus scope와 멘션 account ID로 작성한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/operations"); await loginAs(page, "관리자");
  await page.getByLabel("공유 내용 카테고리").getByRole("button", { name: "보호자 연락" }).click(); await expect(page.getByLabel("공유 내용 세부 유형")).toHaveValue("guardian-contact"); await page.getByLabel("공유할 내용").fill("학생 선택 필요"); await expect(page.getByText("이 유형은 관련 학생을 선택해야 합니다.")).toBeVisible(); await expect(page.getByRole("button", { name: "공유 내용 저장" })).toBeDisabled();
  await page.getByLabel("운영기록 유형 필터").selectOption("instructor-handoff"); await page.getByRole("combobox", { name: "운영기록 학생 필터" }).fill("샘플학생01"); await expect(page.getByRole("option", { name: /샘플학생01/ })).toBeVisible(); await page.getByRole("combobox", { name: "운영기록 학생 필터" }).press("Enter");
  await page.getByLabel("운영기록 필터").getByRole("button", { name: "강사 전달", exact: true }).click();
  await expect(page.getByLabel("운영기록 필터").getByRole("button", { name: "강사 전달", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => mock.getOperationPaths().some((path) => new URL(path).searchParams.get("type") === "INSTRUCTOR_HANDOFF" && new URL(path).searchParams.get("studentId") === "4")).toBe(true);
  await page.getByLabel("공유 내용 카테고리").getByRole("button", { name: "강사 전달" }).click(); await expect(page.getByLabel("공유 내용 세부 유형")).toHaveValue("instructor-handoff"); await page.getByLabel("관련 학생 @검색").fill("샘플학생01"); await page.getByLabel("관련 학생 @검색").press("Enter");
  await page.getByRole("button", { name: "@" }).click(); await page.getByRole("button", { name: "@Young" }).click();
  await expect(page.getByRole("button", { name: "@Young" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("공유할 내용").fill("새 전달 내용"); await page.getByRole("button", { name: "공유 내용 저장" }).click();
  await expect.poll(() => mock.getOperationMutations()).toEqual([expect.objectContaining({ category: "NOTICE", type: "INSTRUCTOR_HANDOFF", relatedStudentId: 4, mentionedAccountIds: [2] })]);
  expect(mock.getOperationPaths().every((path) => !new URL(path).searchParams.has("campusId"))).toBe(true);
  expect(mock.getOperationMutations()[0]).not.toHaveProperty("campusId");
  await expect(page.getByText("운영기록을 저장했습니다.")).toBeVisible();
});

test("STAFF는 capability 없이 운영기록 메뉴와 직접 URL을 사용한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page, { capabilities: [] });
  await page.goto("/operations"); await loginWithCredentials(page, "staff");
  await expect(page).toHaveURL(/\/operations$/); await expect(page.getByRole("link", { name: "운영기록", exact: true })).toBeVisible(); await expect(page.getByText("다음 수업 전 확인해 주세요.")).toBeVisible();
  expect(mock.getOperationPaths().some((path) => new URL(path).pathname.endsWith("/operation-logs"))).toBe(true);
  await expect.poll(() => mock.getOperationStudentCandidateCalls()).toBeGreaterThan(0);
  expect(mock.getStudentListCalls()).toBe(0);
  await page.getByLabel("관련 학생 @검색").fill("샘플학생01"); await expect(page.getByRole("listbox").getByRole("option", { name: /샘플학생01/ })).toBeVisible();
  expect(mock.getOperationStudentCandidateCalls()).toBeGreaterThan(0);
});

test("70명 이상의 운영기록 학생 후보를 @검색과 키보드로 선택한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { manyOperationStudents: true });
  await page.goto("/operations"); await loginAs(page, "관리자");
  const search = page.getByLabel("관련 학생 @검색"); await search.fill("검색학생75 중3");
  await expect(page.getByRole("listbox").getByRole("option", { name: /검색학생75.*중3/ })).toBeVisible(); await search.press("Enter");
  await expect(page.getByText("@검색학생75 · 중3")).toBeVisible();
});

test("학생 후보 조회 실패는 STAFF 운영기록 목록을 숨기지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { failOperationStudentCandidates: true });
  await page.goto("/operations");
  await loginWithCredentials(page, "staff");
  await expect(page.getByText("다음 수업 전 확인해 주세요.")).toBeVisible();
  await expect(page.getByText(/학생 선택지를 불러오지 못했습니다/)).toBeVisible();
  await expect(page.getByRole("button", { name: "학생 선택지 다시 불러오기" })).toBeVisible();
});

test("멘션된 강사의 운영기록 확인은 서버 응답 뒤 한 번만 반영한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/operations"); await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "확인", exact: true }).click();
  await expect(page.getByText("운영기록을 확인했습니다.")).toBeVisible();
  await expect(page.getByText("확인 완료", { exact: true }).last()).toBeVisible();
  expect(mock.getOperationMutations()).toEqual([{ confirmationLogId: 701 }]);
  await expect(page.getByRole("button", { name: "확인", exact: true })).toHaveCount(0);
});

test("태블릿 학생 목록은 우선 열을 줄여 가로로 잘리지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  const table = page.getByRole("table", { name: "학생 목록" });
  await expect(table).toBeVisible();
  const box = await table.boundingBox();
  expect(box).not.toBeNull();
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(768);
});

test("강사 capability 전체 교체 후 서버 최신 목록을 다시 표시한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/instructors");
  await loginAs(page, "관리자");
  await page.getByRole("article", { name: "강사 목록" }).getByRole("button", { name: /Young.*young/ }).click();
  await expect(page.getByRole("button", { name: /Young.*추가 권한 0개/ })).toBeVisible();
  await page.getByRole("checkbox", { name: "학생 계정 생성" }).click();
  await expect.poll(() => mock.getInstructorMutations()).toEqual([["STUDENT_RECORDS", "STUDENT_ACCOUNT_CREATE"]]);
  await expect(page.getByRole("checkbox", { name: "학생 계정 생성" })).toBeChecked();
});

test("관리자는 강사를 추가하고 한 번만 표시되는 임시 비밀번호를 확인한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/instructors");
  await loginAs(page, "관리자");

  await page.getByRole("button", { name: "강사 추가", exact: true }).click();
  const createDialog = page.getByRole("dialog");
  await createDialog.getByLabel("로그인 아이디").fill("minji.kim");
  await createDialog.getByLabel("강사 이름").fill("김민지");
  await createDialog.getByRole("button", { name: "계정 생성", exact: true }).click();

  const secretDialog = page.getByRole("dialog", { name: "김민지 강사를 추가했습니다" });
  await expect(secretDialog).toBeVisible();
  await expect(secretDialog.getByLabel("minji.kim 임시 비밀번호")).toHaveText("TempPass1234");
  expect(mock.getInstructorLifecycleMutations()).toEqual([{ path: "/api/v1/accounts/instructors", body: { loginId: "minji.kim", displayName: "김민지" } }]);
  await secretDialog.getByRole("button", { name: "확인 후 닫기" }).click();
  await expect(page.getByRole("article", { name: "강사 목록" }).getByRole("button", { name: /김민지.*minji\.kim/ })).toBeVisible();
});

test("관리자는 강사 기록을 보존한 채 계정을 비활성화하고 복구한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/instructors");
  await loginAs(page, "관리자");
  await page.getByRole("article", { name: "강사 목록" }).getByRole("button", { name: /Young.*young/ }).click();

  await page.getByRole("button", { name: "계정 비활성화", exact: true }).click();
  const deactivateDialog = page.getByRole("dialog");
  await expect(deactivateDialog.getByText(/담당 반과 과거 수업·출결 기록은 삭제하지 않습니다/)).toBeVisible();
  await deactivateDialog.getByRole("button", { name: "계정 비활성화", exact: true }).click();
  await expect(page.getByText(/이 계정은 로그인할 수 없습니다/)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "학생 계정 생성" })).toBeDisabled();

  await page.getByRole("button", { name: "계정 복구", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "계정 복구", exact: true }).click();
  await expect(page.getByRole("button", { name: "계정 비활성화", exact: true })).toBeVisible();
  expect(mock.getInstructorLifecycleMutations()).toEqual([
    { path: "/api/v1/accounts/instructors/2/status", body: { active: false, version: 0 } },
    { path: "/api/v1/accounts/instructors/2/status", body: { active: true, version: 1 } },
  ]);
});

test("강사 프로필과 담당 반을 저장하고 서버 응답으로 다시 표시한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/instructors");
  await loginAs(page, "관리자");
  await page.getByRole("article", { name: "강사 목록" }).getByRole("button", { name: /Young.*young/ }).click();

  await page.getByRole("button", { name: "프로필 편집" }).click();
  await expect(page.getByLabel("전화번호")).toHaveValue("010-1234-5678");
  await page.getByLabel("전화번호").fill("010-0000-8888");
  await page.getByRole("button", { name: "프로필 저장" }).click();
  await expect.poll(() => mock.getInstructorProfileMutations()[0]?.phone).toBe("010-0000-8888");
  await expect(page.getByText("010-0000-8888", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "담당 반 편집" }).click();

  await page.getByRole("checkbox", { name: /화요 파이썬/ }).check();
  await page.getByRole("button", { name: "담당 반 저장" }).click();
  await expect.poll(() => mock.getInstructorClassMutations()).toEqual([{ changes: [{ classId: 46008, assigned: true, version: 1 }] }]);
  await expect(page.getByRole("button", { name: "담당 반 편집" })).toBeVisible();
  await expect(page.getByText("화요 파이썬", { exact: true })).toBeVisible();
});

test("담당 반 조회가 실패해도 강사 프로필을 표시하고 실패한 영역만 재시도한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { failInstructorClassesOnce: true });
  await page.goto("/instructors");
  await loginAs(page, "관리자");
  await page.getByRole("article", { name: "강사 목록" }).getByRole("button", { name: /Young.*young/ }).click();

  await expect(page.getByText("010-1234-5678", { exact: true })).toHaveText("010-1234-5678");
  await expect(page.getByRole("alert")).toContainText("찾는 내용이 없어요.");
  await page.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(page.getByText("토요 파이썬", { exact: true })).toBeVisible();
  await expect(page.getByText("010-1234-5678", { exact: true })).toHaveText("010-1234-5678");
});

test("모바일에서도 강사 프로필과 가능 시간 편집이 가로로 잘리지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/instructors");
  await loginAs(page, "관리자");
  await page.getByRole("article", { name: "강사 목록" }).getByRole("button", { name: /Young.*young/ }).click();
  await page.getByRole("button", { name: "프로필 편집" }).click();
  await expect(page.getByRole("button", { name: "프로필 저장" })).toBeVisible();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(390);
});

test("강사 목록 재조회가 실패해도 PUT 응답 권한을 유지하고 다음 전체교체에 사용한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { failInstructorRefetchOnce: true });
  await page.goto("/instructors");
  await loginAs(page, "관리자");
  await page.getByRole("article", { name: "강사 목록" }).getByRole("button", { name: /Young.*young/ }).click();
  await page.getByRole("checkbox", { name: "학생 계정 생성" }).click();
  await expect(page.getByRole("checkbox", { name: "학생 계정 생성" })).toBeChecked();
  await expect(page.getByText(/저장된 권한은 화면에 반영했습니다/).first()).toBeVisible();

  await page.getByRole("checkbox", { name: "교안 수정" }).click();
  await expect.poll(() => mock.getInstructorMutations()).toEqual([
    ["STUDENT_RECORDS", "STUDENT_ACCOUNT_CREATE"],
    ["STUDENT_RECORDS", "STUDENT_ACCOUNT_CREATE", "MATERIALS_EDIT"],
  ]);
});

test("운영기록 필터에서 첫 20명 밖의 학생을 찾고 다른 검색을 취소해도 선택을 유지한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { manyOperationStudents: true });
  await page.goto("/operations"); await loginAs(page, "관리자");
  const field = page.getByRole("combobox", { name: "운영기록 학생 필터" });
  await page.getByLabel("운영기록 유형 필터").press("Tab");
  await expect(field).toBeFocused();
  await page.keyboard.insertText("검색학생75");
  await expect(field).toHaveValue("검색학생75");
  await expect(page.getByRole("option", { name: /검색학생75/ })).toBeVisible();
  await field.press("Enter");
  await expect(field).toHaveValue(/검색학생75/);
  await page.keyboard.insertText("검색학생02");
  await expect(field).toHaveValue("검색학생02");
  await field.press("Escape");
  await expect(field).toHaveValue(/검색학생75/);
  await page.getByRole("link", { name: "대시보드" }).first().click();
  await expect(field).toHaveCount(0);
  await page.getByRole("link", { name: "운영기록" }).first().click();
  await expect(field).toHaveValue("전체 학생");
  await field.click();
  await page.getByRole("option", { name: /샘플학생01/ }).click();
  await field.click();
  await page.getByRole("option", { name: "전체 학생" }).click();
  await expect(field).toHaveValue("전체 학생");
});
