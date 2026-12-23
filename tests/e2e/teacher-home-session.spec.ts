import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { installTeacherHomeMock } from "./support/teacher-home-mock";

test("권한 없는 강사는 직접 URL에서 홈으로 돌아오고 회차 명령을 요청하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: [] });
  const requests: string[] = [];
  page.on("request", request => { if (/class-logs|attendance\/today/.test(request.url())) requests.push(request.url()); });
  await page.goto("/attendance"); await loginAs(page, "Young 강사");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("button", { name: "출결 확인", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "수업 기록 쓰기", exact: true })).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("출결 저장 실패는 성공 표시 없이 최신 상태와 남은 선택을 다시 확인한다", async ({ page }) => {
  const mock = await installTeacherHomeMock(page, { failAttendance: true });
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "출결 확인", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("group", { name: "이서윤 출결" }).getByRole("button", { name: "출석", exact: true }).click();
  await dialog.getByRole("button", { name: "출결 저장", exact: true }).click();
  await expect(dialog.getByRole("alert")).toBeFocused();
  await expect(dialog.getByRole("alert")).toContainText("일부 출결이 저장됐을 수 있습니다");
  await expect(dialog.getByRole("group", { name: "이서윤 출결" }).getByRole("button", { name: "출석", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByText(/출결 1건을 저장/)).toHaveCount(0);
  expect(mock.attendanceWrites).toHaveLength(1); expect(mock.forbiddenRequests).toEqual([]);
});

test("열려 있는 피드백 창을 자동 시작 창이 가로막지 않는다", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-08-22T00:59:00Z") });
  await installTeacherHomeMock(page, { auto: true });
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await page.getByRole("tab", { name: /담당 학생 피드백/ }).click();
  await page.getByRole("button", { name: /샘플학생01.*Python C1/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await page.clock.fastForward(2 * 60 * 1000);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.getByRole("dialog", { name: "Python C1 출결 확인" })).toHaveCount(0);
});

test("출결 창은 확인된 시각과 휴원을 분리하고 미확인만 저장한다", async ({ page }) => {
  const mock = await installTeacherHomeMock(page);
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "출결 확인", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Python C1 출결 확인" });
  await expect(dialog.getByText("확인 09:57")).toBeVisible();
  await expect(dialog.getByText(/휴원 중 · 2026-09-01/)).toBeVisible();
  await expect(dialog.getByRole("group", { name: "샘플학생01 출결" })).toHaveCount(0);
  await expect(dialog.getByText(/키오스크/)).toHaveCount(0);
  await dialog.getByRole("button", { name: "보호자 문자" }).click();
  await expect(dialog.getByText("문자를 받을 보호자가 없어요.")).toBeVisible();
  await dialog.getByRole("button", { name: "지각", exact: true }).click();
  await dialog.getByRole("button", { name: "출결 저장", exact: true }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "출결 1건을 저장" })).toBeVisible();
  expect(mock.attendanceWrites).toEqual([{ status: "LATE", items: [{ enrollmentId: 46018, sessionId: 46009, expectedVersion: 0 }] }]);
  expect(mock.forbiddenRequests).toEqual([]);
});

test("편집 중 들어온 출석은 덮어쓰지 않고 재확인한다", async ({ page }) => {
  const mock = await installTeacherHomeMock(page);
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "출결 확인", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "지각", exact: true }).click(); mock.setAttendance("PRESENT");
  await dialog.getByRole("button", { name: "출결 저장", exact: true }).click();
  await expect(dialog.getByText(/편집 중 출결이 변경됐습니다/)).toBeVisible();
  expect(mock.attendanceWrites).toHaveLength(0);
});

test("기록과 선택 메모·데스크 전달을 한 번 저장하고 서버 미작성 목록을 갱신한다", async ({ page }) => {
  const mock = await installTeacherHomeMock(page);
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "수업 기록 쓰기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Python C1 수업 기록" });
  await dialog.getByLabel("오늘 진도", { exact: true }).fill("단계 2, 배포하기");
  await dialog.getByRole("textbox", { name: "수업 기록", exact: true }).fill("페이지를 배포했습니다.");
  await dialog.getByLabel("메모할 학생").selectOption("46018");
  await dialog.getByLabel("이서윤 메모", { exact: true }).fill("다음 시간 오류 해결 이어서");
  await dialog.getByLabel("데스크에 전달", { exact: true }).check();
  await dialog.getByLabel("데스크 전달 내용").fill("다음 주 노트북 지참 안내 부탁드립니다.");
  await dialog.getByRole("button", { name: "기록 저장", exact: true }).click();
  await expect(dialog.getByText(/수업 기록을 저장했습니다/)).toBeVisible();
  expect(mock.writes).toHaveLength(1);
  expect(mock.writes[0].body).toMatchObject({ progress: "단계 2, 배포하기", body: "페이지를 배포했습니다.", studentNotes: [{ enrollmentId: 46018, body: "다음 시간 오류 해결 이어서" }], deskHandoff: "다음 주 노트북 지참 안내 부탁드립니다." });
  await dialog.getByRole("button", { name: "나중에 쓰기" }).click();
  await expect(page.getByText("현재 학기에 기록 안 쓴 수업이 없습니다.")).toBeVisible();
  expect(mock.missingReads()).toBeGreaterThan(1); expect(mock.forbiddenRequests).toEqual([]);
});

test("응답 유실은 같은 요청의 서버 기록을 조회하고 재생성하지 않는다", async ({ page }) => {
  const mock = await installTeacherHomeMock(page, { lostResponse: true });
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "수업 기록 쓰기", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("오늘 진도", { exact: true }).fill("단계 2"); await dialog.getByRole("textbox", { name: "수업 기록", exact: true }).fill("응답을 잃은 기록");
  await dialog.getByRole("button", { name: "기록 저장", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "기록 저장", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: "저장 결과 확인" }).click();
  await expect(dialog.getByText("서버에서 저장된 기록을 확인했습니다.")).toBeVisible();
  expect(mock.writes).toHaveLength(1);
  await dialog.getByRole("button", { name: "나중에 쓰기" }).click(); await page.reload();
  await page.getByRole("button", { name: "수업 기록 쓰기", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("textbox", { name: "수업 기록", exact: true })).toHaveValue("응답을 잃은 기록");
  expect(mock.writes).toHaveLength(1);
});

test("다른 요청의 기록과 충돌하면 입력을 보존하고 명시적으로 서버 기록을 불러온다", async ({ page }) => {
  const mock = await installTeacherHomeMock(page, { conflict: true });
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "수업 기록 쓰기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Python C1 수업 기록" });
  await dialog.getByLabel("오늘 진도", { exact: true }).fill("내 진도"); await dialog.getByRole("textbox", { name: "수업 기록", exact: true }).fill("내 작성 내용");
  await dialog.getByRole("button", { name: "기록 저장", exact: true }).click(); await dialog.getByRole("button", { name: "저장 결과 확인" }).click();
  await expect(dialog.getByRole("textbox", { name: "수업 기록", exact: true })).toHaveValue("내 작성 내용");
  await expect(dialog.getByText("다른 강사가 먼저 남긴 기록")).toBeVisible();
  await dialog.getByRole("button", { name: "서버 기록 불러오기" }).click();
  await page.getByRole("dialog", { name: "작성 중인 내용이 있어요" }).getByRole("button", { name: "닫기" }).click();
  await expect(dialog.getByRole("textbox", { name: "수업 기록", exact: true })).toHaveValue("다른 강사가 먼저 남긴 기록");
  expect(mock.writes).toHaveLength(1);
});

test("미저장 기록에서 ESC는 확인하고 취소하면 입력과 닫기 후 초점을 유지한다", async ({ page }) => {
  await installTeacherHomeMock(page);
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  const opener = page.getByRole("button", { name: "수업 기록 쓰기", exact: true }); await opener.click();
  const dialog = page.getByRole("dialog", { name: "Python C1 수업 기록" });
  await dialog.getByRole("textbox", { name: "수업 기록", exact: true }).fill("아직 저장하지 않은 기록"); await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "계속 작성" }).click();
  await expect(dialog.getByRole("textbox", { name: "수업 기록", exact: true })).toHaveValue("아직 저장하지 않은 기록");
  await page.keyboard.press("Escape"); await page.getByRole("dialog", { name: "작성 중인 내용이 있어요" }).getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toHaveCount(0); await expect(opener).toBeFocused();
});

test("회차별 시작 팝업은 새로고침·탭 복귀에 반복하지 않고 종료 종류는 따로 제안한다", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-08-22T01:01:00Z") });
  await installTeacherHomeMock(page, { auto: true });
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await expect(page.getByRole("dialog", { name: "Python C1 출결 확인" })).toBeVisible();
  await page.getByRole("button", { name: "나중에", exact: true }).click(); await page.reload();
  await expect(page.getByRole("heading", { name: "강사 홈", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "출결 확인", exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("focus"))); await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.clock.fastForward(2 * 60 * 60 * 1000);
  await expect(page.getByRole("dialog", { name: "Python C1 수업 기록" })).toBeVisible();
});

test("겹치는 수업은 회차 ID로 따로 열고 한 번에 한 창만 표시한다", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-08-22T01:01:00Z") });
  await installTeacherHomeMock(page, { auto: true, overlapping: true });
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await expect(page.getByRole("dialog")).toHaveCount(1); await page.getByRole("button", { name: "나중에", exact: true }).click();
  await page.getByRole("button", { name: "출결 확인", exact: true }).nth(1).click();
  await expect(page.getByRole("dialog", { name: "겹치는 별도 수업 출결 확인" })).toBeVisible();
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) test(`${viewport.width}px 강사 홈·시작·종료 창은 긴 한국어와 인접 컨트롤이 겹치지 않는다`, async ({ page }, testInfo) => {
  await page.setViewportSize(viewport); await installTeacherHomeMock(page, { longName: true });
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await expect(page.getByRole("button", { name: "출결 확인", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: /확인할 기록/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "출결 확인", exact: true })).toHaveCSS("background-color", "rgb(20, 24, 31)");
  await expect(page.getByText("@Young · 확인 필요")).toBeVisible();
  await expect(page.getByRole("button", { name: "확인", exact: true })).toHaveCount(1);
  await expect(page.getByRole("region", { name: "나에게 온 전달" }).getByRole("button", { name: "확인" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath(`t-home-${viewport.width}.png`), fullPage: true });
  await page.getByRole("tab", { name: /확인할 기록/ }).click();
  await expect(page.getByRole("region", { name: "나에게 온 전달" })).toHaveCount(1);
  await page.getByRole("tab", { name: /담당 학생 피드백/ }).click();
  await page.getByRole("button", { name: "출결 확인", exact: true }).click();
  let dialog = page.getByRole("dialog"); await expect(dialog.getByText(/휴원 중/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "출결 저장", exact: true })).toHaveCSS("background-color", "rgb(20, 24, 31)");
  const save = dialog.getByRole("button", { name: "출결 저장" });
  await expect(save).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByRole("button", { name: "보호자 문자" })).toHaveAttribute("aria-expanded", "false");
  const group = dialog.getByRole("group", { name: "이서윤 출결" });
  const boxes = await group.getByRole("button").evaluateAll(buttons => buttons.map(button => { const rect = button.getBoundingClientRect(); return { y: rect.y, height: rect.height }; }));
  expect(new Set(boxes.map(box => box.y)).size).toBe(1); expect(Math.min(...boxes.map(box => box.height))).toBeGreaterThanOrEqual(viewport.width < 900 ? 44 : 40);
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`t-class-start-${viewport.width}.png`) });
  await dialog.getByRole("button", { name: "나중에", exact: true }).click(); await page.getByRole("button", { name: "수업 기록 쓰기", exact: true }).click();
  dialog = page.getByRole("dialog"); await expect(dialog.getByLabel("오늘 진도", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "기록 저장", exact: true })).toHaveCSS("background-color", "rgb(20, 24, 31)");
  const inputBox = await dialog.getByLabel("오늘 진도", { exact: true }).boundingBox();
  expect(inputBox!.height).toBeGreaterThanOrEqual(viewport.width < 900 ? 44 : 40);
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`t-class-end-${viewport.width}.png`) });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("오늘 진도는 반 교안 순서에서 직전 기록 다음 챕터를 채우고 저장 뒤 다음 진도와 미작성 목록이 맞는다", async ({ page }) => {
  const mock = await installTeacherHomeMock(page, { lessonPlan: true });
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  const opener = page.getByRole("button", { name: "수업 기록 쓰기", exact: true }); await opener.click();
  const dialog = page.getByRole("dialog", { name: "Python C1 수업 기록" });
  const progress = dialog.getByRole("combobox", { name: "오늘 진도", exact: true });
  await expect(progress.locator("option:checked")).toHaveText("Python 기초 · 3강 함수");
  await expect(progress).toHaveAccessibleDescription(/지난 수업\(8\/15\) 진도 다음 챕터를 채웠습니다/);
  // 게시 교안만 과정 연결 순서대로, 챕터는 목차 순서대로 보인다.
  await expect(progress.locator("optgroup")).toHaveCount(2);
  await expect(progress.locator("optgroup").first()).toHaveAttribute("label", "Python 기초");
  await expect(progress.locator("option", { hasText: "초안" })).toHaveCount(0);
  // 기본값만 채운 상태는 작성 중으로 보지 않는다.
  await dialog.getByRole("button", { name: "나중에 쓰기" }).click();
  await expect(dialog).toHaveCount(0); await expect(opener).toBeFocused();
  await opener.click();
  await expect(progress.locator("option:checked")).toHaveText("Python 기초 · 3강 함수");
  await progress.selectOption({ label: "목차에 없음 · 직접 입력" });
  await expect(dialog.getByRole("textbox", { name: "직접 입력한 진도" })).toHaveValue("");
  await progress.selectOption({ label: "Python 기초 · 3강 함수" });
  await expect(dialog.getByRole("textbox", { name: "직접 입력한 진도" })).toHaveCount(0);
  await dialog.getByRole("textbox", { name: "수업 기록", exact: true }).fill("함수를 정의하고 호출했습니다.");
  await dialog.getByRole("button", { name: "기록 저장", exact: true }).click();
  await expect(dialog.getByText(/다음 수업 기본 진도: Python 응용 · 1강 리스트/)).toBeVisible();
  expect(mock.writes).toHaveLength(1);
  expect(mock.writes[0].body).toMatchObject({ progress: "Python 기초 · 3강 함수", body: "함수를 정의하고 호출했습니다." });
  await expect(progress).toHaveAccessibleDescription("저장된 진도입니다. 고치려면 다른 챕터를 고르세요.");
  await dialog.getByRole("button", { name: "나중에 쓰기" }).click();
  await expect(page.getByText("현재 학기에 기록 안 쓴 수업이 없습니다.")).toBeVisible();
});

test("교안 순서를 못 읽으면 오류와 재시도를 보여 주고 먼저 적은 진도는 다시 불러와도 직접 입력으로 저장한다", async ({ page }) => {
  const mock = await installTeacherHomeMock(page, { lessonPlanFails: true });
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "수업 기록 쓰기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Python C1 수업 기록" });
  await expect(dialog.getByRole("alert").filter({ hasText: "교안 순서를 불러오지 못했습니다" })).toBeVisible();
  await dialog.getByRole("textbox", { name: "오늘 진도", exact: true }).fill("복습과 질문 시간");
  mock.restoreLessonPlan();
  await dialog.getByRole("button", { name: "교안 순서 다시 불러오기" }).click();
  const progress = dialog.getByRole("combobox", { name: "오늘 진도", exact: true });
  await expect(progress.locator("option:checked")).toHaveText("목차에 없음 · 직접 입력");
  await expect(dialog.getByRole("textbox", { name: "직접 입력한 진도" })).toHaveValue("복습과 질문 시간");
  await dialog.getByRole("textbox", { name: "수업 기록", exact: true }).fill("지난 내용을 복습했습니다.");
  await dialog.getByRole("button", { name: "기록 저장", exact: true }).click();
  await expect(dialog.getByText(/수업 기록을 저장했습니다/)).toBeVisible();
  expect(mock.writes[0].body).toMatchObject({ progress: "복습과 질문 시간" });
});

test("이 반의 첫 회차는 교안 첫 챕터를 채운다", async ({ page }) => {
  const mock = await installTeacherHomeMock(page, { lessonPlanFails: true });
  mock.restoreLessonPlan();
  await page.goto("/dashboard"); await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "수업 기록 쓰기", exact: true }).click();
  const progress = page.getByRole("dialog", { name: "Python C1 수업 기록" }).getByRole("combobox", { name: "오늘 진도", exact: true });
  await expect(progress.locator("option:checked")).toHaveText("Python 기초 · 1강 변수와 출력");
  await expect(progress).toHaveAccessibleDescription(/이 반의 첫 기록이라 교안 첫 챕터를 채웠습니다/);
});

test("나에게 온 전달을 확인하면 공유 피드의 확인 필요 표시도 사라진다", async ({ page }) => {
  await installTeacherHomeMock(page);
  await page.goto("/dashboard");
  await loginAs(page, "Young 강사");
  await expect(page.getByText("@Young · 확인 필요")).toBeVisible();
  await page.getByRole("region", { name: "나에게 온 전달" }).getByRole("button", { name: "확인" }).click();
  await expect(page.getByText("@Young", { exact: true })).toBeVisible();
  await expect(page.getByText("@Young · 확인 필요")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "확인", exact: true })).toHaveCount(0);
});

test("390px 출결 12명 명단 끝에서도 저장 바가 보인다", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installTeacherHomeMock(page, { extraStudents: 10, bothUnconfirmed: true });
  await page.goto("/dashboard");
  await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "출결 확인", exact: true }).click();
  const rows = page.getByRole("list", { name: "수업 출결", exact: true }).getByRole("listitem");
  await expect(rows).toHaveCount(12);
  const save = page.getByRole("button", { name: "출결 저장" });
  await expect(save).toBeInViewport({ ratio: 1 });
  await rows.first().getByRole("button", { name: "지각" }).click();
  await expect(save).toBeEnabled();
  const before = await save.boundingBox();
  await rows.last().scrollIntoViewIfNeeded();
  await expect(rows.first()).not.toBeInViewport();
  await expect(rows.last()).toBeInViewport({ ratio: 1 });
  await expect(save).toBeInViewport({ ratio: 1 });
  expect(await save.boundingBox()).toEqual(before);
  await page.screenshot({ path: testInfo.outputPath("roster-390.png") });
});

test("다른 회차에 같은 이름과 학년의 학생이 있으면 수업 시작과 수업 관리 창에 담당 학생 번호만 보인다", async ({ page }) => {
  await installTeacherHomeMock(page, { namesakeInOtherSession: true, bothUnconfirmed: true });
  await page.goto("/dashboard");
  await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "출결 확인", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("group", { name: /샘플학생01 · 초5 · 학생\s+#4 출결/ })).toBeVisible();
  await expect(dialog).not.toContainText(/학생\s+#9/);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "수업 관리", exact: true }).first().click();
  await expect(dialog.getByRole("article").filter({ hasText: "샘플학생01" })).toContainText(/초5 · 학생\s+#4/);
  await expect(dialog).not.toContainText(/학생\s+#9/);
});
