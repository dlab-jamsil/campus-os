import { openExerciseSettings, openPaper, pageTool, waitForLessonAutosave } from "./support/lesson-authoring";
import { showReaderPane } from "./support/lesson-reader-pane";
import { expect, expectDialogFitsViewport, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("교안 수정 권한이 없는 강사는 진단 테스트 직접 URL을 열 수 없다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: [] });
  await page.goto("/testing");
  await loginAs(page, "Young 강사");
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.evaluate(() => {
    window.history.pushState({}, "", "/testing");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("button", { name: "저장", exact: true })).toHaveCount(0);
});

test("관리자는 문서 블록을 추가하고 학생 화면과 같은 내용으로 확인한 뒤 서버에 저장한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { includeSecondCurriculumCourse: true });
  await page.goto("/lessons");
  await loginAs(page, "관리자");

  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await page.getByRole("button", { name: /챕터 열기$/ }).first().click();
  await expect(page.getByRole("button", { name: "챕터 편집", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "저장", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await expect(page.getByText("현재는 임시 저장 단계입니다.", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("연결 과정")).toHaveCount(0);
  await expect(page.getByLabel("대상", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("공개 상태")).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "페이지 선택", exact: true }).locator("option")).toHaveCount(4);
  await expect(page.getByLabel("코드 언어", { exact: true })).toHaveCount(0);

  await openExerciseSettings(page);
  await page.getByRole("button", { name: /^채점 테스트/ }).click();
  const comparison = page.getByRole("combobox", { name: "비교 방식" });
  await comparison.selectOption("CODE_LINES");
  await expect(page.getByLabel("Python 실습 1 테스트 1 입력")).toHaveCount(0);
  await comparison.selectOption("OUTPUT_CONTAINS");
  await page.getByLabel("Python 실습 1 테스트 1 기대 출력").fill("<class '__main__.Student'>");
  await openPaper(page);

  await page.getByLabel("추가할 블록").selectOption("code");
  await page.getByLabel("코드 언어").last().selectOption("javascript");
  await page.getByLabel("예제 코드").last().fill('console.log("블록 편집 확인");');
  await page.getByRole("button", { name: "보기 화면", exact: true }).click();
  await expect(page.getByRole("region", { name: "교안 설명" })).toContainText('console.log("블록 편집 확인");');
  await openPaper(page);
  await page.getByRole("button", { name: /번 블록 위로 이동/ }).last().click();
  await page.getByLabel("추가할 블록").selectOption("paragraph");
  const paragraphCount = await page.getByRole("textbox", { name: "본문 내용", exact: true }).count();
  await page.getByRole("button", { name: /번 블록 삭제/ }).last().click();
  await expect(page.getByRole("dialog")).not.toContainText("학습 기록");
  await page.getByRole("dialog").getByRole("button", { name: "블록 삭제", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "본문 내용", exact: true })).toHaveCount(paragraphCount - 1);
  await page.getByRole("button", { name: "코드 실습으로 옮기기", exact: true }).last().click();

  await page.getByRole("button", { name: "보기 화면", exact: true }).click();
  await expect(page.getByRole("button", { name: "챕터 편집", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "목차 닫기", exact: true })).toBeVisible();
  const previewPages = page.getByLabel("교안 챕터와 페이지");
  await previewPages.getByRole("button", { name: /2.*생성자와 self/ }).click();
  await expect(page.getByRole("region", { name: "교안 설명" }).getByRole("heading", { name: "생성자와 self", exact: true })).toBeVisible();
  await previewPages.getByRole("button", { name: /3.*메서드 만들기/ }).click();
  await expect(page.getByText("메서드는 객체가 수행하는 동작입니다.", { exact: true })).toBeVisible();
  await previewPages.getByRole("button", { name: /4.*학생 관리 프로젝트/ }).click();
  await expect(page.getByText("학생 객체 네 개를 리스트에 담아 출력하세요.", { exact: true })).toBeVisible();
  await previewPages.getByRole("button", { name: "1 객체지향", exact: true }).click();
  await page.getByRole("tab", { name: "코딩 3", exact: true }).click();
  await expect(page.getByLabel("실행할 JavaScript 코드")).toHaveText('console.log("블록 편집 확인");');
  const javascriptEditor = page.getByLabel("JavaScript 코드 실행기");
  await expect(javascriptEditor.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
  await javascriptEditor.getByRole("button", { name: "실행", exact: true }).click();
  await expect(javascriptEditor.getByLabel("터미널")).toContainText("블록 편집 확인");

  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await waitForLessonAutosave(page);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  expect((mock.getLessonMutations().at(-1)?.units as Array<Record<string, unknown>>).map((unit) => ({ id: unit.id, sequence: unit.sequence }))).toEqual([
    { id: 401, sequence: 1 },
  ]);
  expect(mock.getLessonMutations().at(-1)?.courseId).toBeUndefined();
  expect(((mock.getLessonMutations().at(-1)?.units as Array<Record<string, unknown>>)[0].gradingRules as Array<Record<string, unknown>>)[0]).toMatchObject({ blockId: "code-1", comparison: "OUTPUT_CONTAINS" });
  await page.getByRole("button", { name: "강의 목차로 돌아가기", exact: true }).click();
  await page.getByRole("navigation", { name: "이동 경로" }).getByRole("button", { name: "교안", exact: true }).click();
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await page.getByRole("button", { name: /챕터 열기$/ }).first().click();
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();

  await openExerciseSettings(page);
  await page.getByRole("tab", { name: "코딩 3", exact: true }).click();
  await expect(page.getByLabel("시작 코드")).toHaveText('console.log("블록 편집 확인");');
  await openPaper(page);
  await page.getByRole("combobox", { name: "페이지 선택", exact: true }).selectOption({ index: 3 });
  await page.getByRole("button", { name: "보기 화면", exact: true }).click();
  await expect(page.getByRole("region", { name: "교안 설명" })).toContainText("학생 객체 네 개를 리스트에 담아 출력하세요.");
});

test("readiness가 꺼진 언어는 이유를 표시하고 실행 요청을 보내지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { javascriptRuntimeUnavailable: true });
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await page.getByRole("button", { name: /챕터 열기$/ }).first().click();
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await page.getByLabel("추가할 블록").selectOption("code");
  await page.getByLabel("코드 언어").last().selectOption("javascript");
  await page.getByRole("button", { name: "코드 실습으로 옮기기", exact: true }).last().click();
  await page.getByRole("button", { name: "보기 화면", exact: true }).click();
  await page.getByRole("tab", { name: "코딩 3", exact: true }).click();

  const editor = page.getByLabel("JavaScript 코드 편집기");
  await expect(editor.getByRole("button", { name: "실행", exact: true })).toBeDisabled();
  await expect(editor.getByLabel("터미널")).toContainText("이 언어 실행기는 아직 연결되지 않았습니다.");
  expect(mock.getLessonCodeRuns()).toEqual([]);
});

test("관리자는 단원 파일을 업로드하고 완료된 파일만 교안에 연결한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { lessonUploadDelayMs: 120 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await page.getByRole("button", { name: /챕터 열기$/ }).first().click();
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();

  await pageTool(page, "첨부 자료");
  await page.getByRole("button", { name: "자료 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "자료 추가" });
  await expectDialogFitsViewport(page, dialog);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await dialog.getByLabel("자료 유형").selectOption("file");
  await dialog.getByLabel("자료명").fill("반복문 연습 문제");
  await dialog.getByLabel("파일 선택").setInputFiles({ name: "반복문-연습.pdf", mimeType: "application/pdf", buffer: Buffer.from([1, 2, 3, 4]) });
  await dialog.getByRole("button", { name: "추가", exact: true }).click();

  await expect(dialog.getByText("파일을 올리고 있습니다.", { exact: true })).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("반복문 연습 문제", { exact: true })).toBeVisible();
  await expect(page.getByText("반복문-연습.pdf", { exact: true })).toBeVisible();
  expect(mock.getLessonUploadRequests().map(({ method }) => method)).toEqual(["CREATE", "UPLOAD", "COMPLETE"]);
  await expect.poll(() => mock.getLessonMutations().length).toBeGreaterThan(0);
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toHaveCount(0);
  const attachments = (mock.getLessonMutations().at(-1)?.units as Array<{ attachments: Array<Record<string, unknown>> }>)[0].attachments;
  expect(attachments[0]).toMatchObject({ type: "FILE", uploadId: 8001, originalFileName: "반복문-연습.pdf", contentType: "application/pdf", sizeBytes: 4 });
});

test("파일 업로드 실패는 저장 성공으로 표시하지 않고 다시 시도할 수 있다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { lessonUploadFailureOnce: true });
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await page.getByRole("button", { name: /챕터 열기$/ }).first().click();
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await pageTool(page, "첨부 자료");
  await page.getByRole("button", { name: "자료 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "자료 추가" });
  await dialog.getByLabel("자료 유형").selectOption("file");
  await dialog.getByLabel("자료명").fill("반복문 연습 문제");
  await dialog.getByLabel("파일 선택").setInputFiles({ name: "반복문-연습.pdf", mimeType: "application/pdf", buffer: Buffer.from([1, 2, 3, 4]) });
  await dialog.getByRole("button", { name: "추가", exact: true }).click();

  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(page.getByText("반복문 연습 문제", { exact: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: "다시 시도", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("반복문 연습 문제", { exact: true })).toBeVisible();
  expect(mock.getLessonUploadRequests().filter(({ method }) => method === "COMPLETE")).toHaveLength(1);
});

test("진행 중인 파일 업로드를 취소하면 교안에 연결하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { lessonUploadDelayMs: 1_000 });
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await page.getByRole("button", { name: /챕터 열기$/ }).first().click();
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await pageTool(page, "첨부 자료");
  await page.getByRole("button", { name: "자료 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "자료 추가" });
  await dialog.getByLabel("자료 유형").selectOption("file");
  await dialog.getByLabel("자료명").fill("취소할 자료");
  await dialog.getByLabel("파일 선택").setInputFiles({ name: "반복문-연습.pdf", mimeType: "application/pdf", buffer: Buffer.from([1, 2, 3, 4]) });
  await dialog.getByRole("button", { name: "추가", exact: true }).click();
  await dialog.getByRole("button", { name: "업로드 취소", exact: true }).click();

  await expect(dialog.getByRole("alert")).toContainText("업로드를 취소했습니다");
  await expect(dialog.getByRole("button", { name: "다시 시도", exact: true })).toBeEnabled();
  await expect(page.getByText("취소할 자료", { exact: true })).toHaveCount(0);
  expect(mock.getLessonUploadRequests().filter(({ method }) => method === "COMPLETE")).toHaveLength(0);
});

test("관리자는 AI Markdown을 붙여 넣고 단원을 추가하거나 삭제해 저장한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/lessons");
  await loginAs(page, "관리자");

  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await page.getByRole("button", { name: /챕터 열기$/ }).first().click();
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await pageTool(page, "페이지 추가");
  await expect(page.getByRole("combobox", { name: "페이지 선택", exact: true }).locator("option")).toHaveCount(5);
  await page.getByLabel("페이지 제목").fill("AI와 반복문");
  await page.getByRole("tab", { name: "Markdown 편집" }).click();
  await page.getByRole("textbox", { name: "교안 Markdown", exact: true }).fill(`## 학습 목표

- 반복문의 목적을 설명합니다.
- range()를 사용합니다.

\`\`\`python
for number in range(3):
    print(number)
\`\`\`

> [!PRACTICE] 직접 해보기
> 다섯 번 출력하도록 바꿔보세요.`);
  await page.getByRole("tab", { name: "일반 편집" }).click();
  await expect(page.getByRole("textbox", { name: "제목 내용", exact: true })).toHaveValue("학습 목표");
  await expect(page.getByLabel("예제 코드")).toHaveValue(/range\(3\)/);
  await expect(page.getByRole("textbox", { name: "실습 제목", exact: true })).toHaveValue("직접 해보기");

  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  const addedUnits = mock.getLessonMutations().at(-1)?.units as Array<Record<string, unknown>>;
  expect(addedUnits).toHaveLength(5);
  expect(addedUnits[4]).toMatchObject({ sequence: 5, title: "AI와 반복문" });
  expect(addedUnits[4]).not.toHaveProperty("id");

  await pageTool(page, "페이지 삭제");
  await page.getByRole("dialog", { name: "페이지를 삭제할까요?" }).getByRole("button", { name: "페이지 삭제", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "페이지 선택", exact: true }).locator("option")).toHaveCount(4);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  const retainedUnits = mock.getLessonMutations().at(-1)?.units as Array<Record<string, unknown>>;
  expect(retainedUnits.map((unit) => ({ id: unit.id, sequence: unit.sequence }))).toEqual([
    { id: 401, sequence: 1 }, { id: 402, sequence: 2 }, { id: 403, sequence: 3 }, { id: 404, sequence: 4 },
  ]);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("tab", { name: "Markdown 편집" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("교안 만들기 모달은 배경 그리드와 분리되어 레이아웃을 유지한다", async ({ page }) => {
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  await page.evaluate(() => { document.body.style.minHeight = "3000px"; });

  const panel = page.getByTestId("lesson-library");
  const before = await panel.boundingBox();
  await page.getByRole("button", { name: "교안 만들기", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: "교안 만들기" });
  await expect(dialog).toBeVisible();
  await expect(page.locator("body > .schedule-modal-backdrop")).toBeVisible();
  expect(await panel.boundingBox()).toEqual(before);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");

  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toHaveCount(0);
  expect(await panel.boundingBox()).toEqual(before);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
  expect(await page.evaluate(() => document.body.style.paddingRight)).toBe("");
});

test("관리자는 과정 선택 없이 독립된 빈 교안을 만든다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { includeSecondCurriculumCourse: true });
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "교안 만들기", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: "교안 만들기" });
  await dialog.getByLabel("교안명").fill("Python C2 프로젝트");
  await expect(dialog.getByLabel("과정")).toHaveCount(0);
  await dialog.getByLabel("교안 설명").fill("한 교안 안에서 프로젝트의 전체 단원을 이어서 학습합니다.");
  await dialog.getByRole("button", { name: "교안 만들기", exact: true }).click();

  await expect(page).toHaveURL(/\/lessons\?collection=602$/);
  await expect(page.getByText("아직 챕터가 없습니다. 챕터를 추가해 목차를 구성해 주세요.", { exact: true })).toBeVisible();
  expect(mock.getLessonCollectionMutations().at(-1)).toMatchObject({
    title: "Python C2 프로젝트",
    summary: "한 교안 안에서 프로젝트의 전체 단원을 이어서 학습합니다.",
    lessonIds: [],
  });
});

test("챕터 편집은 과정 연결과 공개 설정을 콘텐츠 입력에 섞지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page);
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await page.getByRole("button", { name: /챕터 열기$/ }).first().click();
  await expect(page.getByRole("button", { name: "수업 연결", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await pageTool(page, "챕터 설정");
  await expect(page.getByLabel("챕터명")).toBeVisible();
  await expect(page.getByLabel("챕터 설명")).toBeVisible();
  await expect(page.getByLabel("연결 과정")).toHaveCount(0);
  await expect(page.getByLabel("대상", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("공개 상태")).toHaveCount(0);
});

test("보고 있던 페이지에서 편집으로 전환하고 교안 설명을 온전히 표시한다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await page.getByRole("button", { name: /챕터 열기$/ }).first().click();

  const tocToggle = page.getByRole("button", { name: /^목차 (열기|닫기)$/ });
  const tocBox = await page.getByRole("complementary", { name: /목차/ }).boundingBox();
  const toggleBox = await tocToggle.boundingBox();
  expect(toggleBox!.x + toggleBox!.width).toBeLessThanOrEqual(tocBox!.x + tocBox!.width);
  await expect(page.getByRole("combobox", { name: "챕터 선택" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "이전 챕터", exact: true })).toHaveCount(0);
  await tocToggle.click();
  await expect(page.getByLabel("교안 챕터와 페이지")).toHaveCount(0);
  await tocToggle.click();
  const tableOfContents = page.getByLabel("교안 챕터와 페이지");
  await tableOfContents.getByRole("button", { name: /3.*메서드 만들기/ }).click();
  await expect(page).toHaveURL(/page=403/);
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();

  await expect(page.getByLabel("페이지 제목")).toHaveValue("메서드 만들기");
  await expect(page.getByRole("combobox", { name: "페이지 선택", exact: true })).toHaveValue("2");

  const header = page.getByTestId("lesson-book-header");
  await expect(header.locator('[aria-current="page"]')).toContainText("메서드 만들기");
  await page.getByRole("button", { name: "보기 화면", exact: true }).click();
  await expect(header.locator('[aria-current="page"]')).toContainText("메서드 만들기");
  await expect(page.getByRole("region", {name:"교안 설명",exact:true})).toContainText("메서드 만들기");

});

test("관리자는 교안 목차에 챕터와 첫 페이지를 추가한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await page.getByRole("button", { name: "챕터 추가", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: "챕터 추가" });
  await dialog.getByLabel("챕터명").fill("프로젝트 설계");
  await dialog.getByLabel("첫 페이지명").fill("요구사항 살펴보기");
  await dialog.getByLabel("작성 상태").selectOption({ label: "공개에 포함" });
  await dialog.getByRole("button", { name: "챕터 추가", exact: true }).click();

  await expect(page).toHaveURL(/collection=601&chapter=202/);
  expect(mock.getLessonMutations().at(-1)).toMatchObject({
    title: "프로젝트 설계",
    audience: "STUDENT",
    units: [{ sequence: 1, title: "요구사항 살펴보기", contentSchemaVersion: 1 }],
  });
  expect(mock.getLessonCollectionMutations().at(-1)?.lessonIds).toEqual([201, 202]);
});

test("학생은 서버가 공개한 본인 범위 교안을 같은 블록 렌더러로 읽는다", async ({ page }) => {
  await page.goto("/login");
  await loginAs(page, "샘플학생01");
  await page.goto("/lessons?lesson=201");
  await expect(page).toHaveURL(/\/lessons\?collection=601&chapter=201&page=401$/);
  await expect(page.getByRole("complementary", { name: "주 메뉴" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "강의실 나가기", exact: true })).toBeVisible();
  await expect(page.getByText("페이지 1 / 4", { exact: true })).toBeVisible();
  await expect(page.getByText("class는 객체를 만들기 위한 설계도입니다.", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "교안 설명" }).getByRole("heading", { name: "생성자와 self", exact: true })).toHaveCount(0);
  await expect(page.getByLabel("주 메뉴")).toHaveCount(0);
  await expect(page.getByTestId("lesson-book-header").getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByLabel("교안 설명").first()).toBeVisible();
  await expect(page.getByRole("complementary", { name: "문제 풀이" })).toBeVisible();
  await expect(page.getByRole("tablist", { name: "문제 선택" })).toBeVisible();
  await expect(page.getByRole("separator", { name: "교안과 문제 영역 너비 조절" }).first()).toBeVisible();
  await page.getByRole("button", { name: "목차 열기", exact: true }).click();
  await expect(page.getByLabel("교안 챕터와 페이지").getByRole("button", { name: /생성자와 self/ })).toBeEnabled();
  const runner = page.getByLabel("Python 코드 실행기").first();
  await runner.getByLabel("실행할 Python 코드").fill("print('hello')");
  await runner.getByRole("button", { name: "실행", exact: true }).click();
  await expect(runner.getByLabel("터미널")).toContainText("실행을 마쳤습니다.");
  await expect(page.getByText("모든 테스트를 통과했습니다!", { exact: true })).toHaveCount(0);
  await runner.getByRole("button", { name: "채점하기", exact: true }).click();
  await expect(runner.getByText("아직 정답이 아닙니다.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "다음 페이지", exact: true })).toBeEnabled();

  await runner.getByLabel("실행할 Python 코드").fill("print(Student)");
  await runner.getByRole("button", { name: "실행", exact: true }).click();
  await expect(runner.getByLabel("터미널").getByText("<class '__main__.Student'>", { exact: true })).toBeVisible();
  await runner.getByRole("button", { name: "채점하기", exact: true }).click();
  await expect(runner.getByText("정답입니다.", { exact: true })).toBeVisible();
  await expect(page.getByRole("status", { name: "이 페이지의 실습을 통과했어요!" })).toBeVisible();
  await page.getByRole("button", { name: "다음 페이지", exact: true }).click();
  await expect(page.getByRole("region", { name: "교안 설명" }).getByRole("heading", { name: "생성자와 self", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/page=402/);
  await page.getByRole("button", { name: "다음 페이지", exact: true }).click();
  await expect(page.getByText("메서드는 객체가 수행하는 동작입니다.", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/page=403/);
  await page.reload();
  await expect(page.getByText("메서드는 객체가 수행하는 동작입니다.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "저장", exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await page.getByLabel("교안 설명").first().evaluate((element) => getComputedStyle(element).overflowY)).toBe("auto");
});

test("학생은 마지막 페이지를 완료한 뒤 다음 챕터 첫 페이지로 이어간다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { includeSecondLessonChapter: true });
  await page.goto("/login");
  await loginAs(page, "샘플학생01");
  await page.goto("/lessons?collection=601&chapter=201&page=401");

  const runner = page.getByLabel("Python 코드 실행기").first();
  await runner.getByLabel("실행할 Python 코드").fill("print(Student)");
  await runner.getByRole("button", { name: "실행", exact: true }).click();
  await runner.getByRole("button", { name: "채점하기", exact: true }).click();
  await expect(page.getByRole("status", { name: "이 페이지의 실습을 통과했어요!" })).toBeVisible();
  for (const [pageId, title] of [
    [402, "생성자와 self"],
    [403, "메서드 만들기"],
    [404, "학생 관리 프로젝트"],
  ] as const) {
    await page.getByRole("button", { name: "다음 페이지", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`collection=601&chapter=201&page=${pageId}`));
    await expect(page.getByRole("region", { name: "교안 설명" }).getByRole("heading", { name: title, exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "활동 완료", exact: true }).click();
  await expect(page.getByLabel("학습 상태")).toHaveText("페이지 완료");

  const continueButton = page.getByRole("button", { name: "반복문 프로젝트 챕터로 이동", exact: true });
  await expect(continueButton).toContainText("다음 챕터");
  await continueButton.click();

  await expect(page).toHaveURL(/collection=601&chapter=202&page=405/);
  await expect(page.getByRole("region", { name: "교안 설명" }).getByRole("heading", { name: "반복문으로 목록 출력하기", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "목차 열기", exact: true }).click();
  await expect(page.getByLabel("교안 챕터와 페이지").getByRole("button", { name: /챕터 2 반복문 프로젝트/ })).toHaveAttribute("aria-expanded", "true");
});

test("마지막 제출 페이지가 미완료여도 다음 챕터로 이동한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { includeSecondLessonChapter: true, lastLessonPageSubmissionPending: true });
  await page.goto("/login");
  await loginAs(page, "샘플학생01");
  await page.goto("/lessons?collection=601&chapter=201&page=401");

  await expect(page).toHaveURL(/page=401/);
  await expect(page.getByLabel("Python 코드 실행기").first()).toBeVisible();
  await page.goto("/lessons?collection=601&chapter=201&page=404");

  await expect(page).toHaveURL(/page=404/);
  await expect(page.getByRole("button", { name: "반복문 프로젝트 챕터로 이동", exact: true })).toBeEnabled();
  await expect(page.getByText("다음 챕터", { exact: true })).toBeVisible();
  await expect(page.getByText("이 교안의 학습을 마쳤습니다", { exact: true })).toHaveCount(0);
});

test("교안 한 페이지는 데스크톱에서 자료와 코드로 나뉘고 모바일에서 교안·실습을 전환한다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await page.getByRole("button", { name: /챕터 열기$/ }).first().click();

  const tableOfContents = page.getByLabel("교안 챕터와 페이지");
  await expect(tableOfContents).toBeVisible();
  await expect(page.getByText("페이지 1 / 4", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "교안 설명" }).getByRole("heading", { name: "생성자와 self", exact: true })).toHaveCount(0);
  const explanation = page.getByLabel("교안 설명").first();
  const code = page.getByRole("complementary", { name: "문제 풀이" });
  const desktopExplanation = await explanation.boundingBox();
  const desktopCode = await code.boundingBox();
  expect(desktopExplanation).not.toBeNull();
  expect(desktopCode).not.toBeNull();
  expect(desktopCode!.x).toBeGreaterThanOrEqual(desktopExplanation!.x + desktopExplanation!.width - 1);
  expect(desktopCode!.height).toBeGreaterThan(300);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await explanation.evaluate((element) => getComputedStyle(element).overflowY)).toBe("auto");

  await tableOfContents.getByRole("button", { name: /2.*생성자와 self/ }).click();
  await expect(page).toHaveURL(/collection=601&chapter=201&page=402/);
  await expect(page.getByRole("region", { name: "교안 설명" }).getByRole("heading", { name: "생성자와 self", exact: true })).toBeVisible();

  for (const width of [820, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await showReaderPane(page, "교안");
    await expect(explanation).toBeVisible();
    await expect(code).toBeHidden();
    await showReaderPane(page);
    await expect(code).toBeVisible();
    await expect(explanation).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test("교안 상세 진입은 브라우저 뒤로가기에서 교안 목록을 복원한다", async ({ page }) => {
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("link", { name: "교안/자료", exact: true }).click();
  await page.getByRole("button", { name: /파이썬 기초 학습 순서/ }).click();
  await expect(page).toHaveURL(/\/lessons\?collection=601$/);

  await page.goBack();

  await expect(page).toHaveURL(/\/lessons$/);
  await expect(page.getByRole("button", { name: /파이썬 기초 학습 순서/ })).toBeVisible();
  await expect(page.getByLabel("예제 코드")).toHaveCount(0);

  await page.goBack();
  await expect(page).toHaveURL(/\/students$/);
});

test("교안 목록 오류는 fixture로 숨기지 않고 같은 API를 다시 불러온다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { lessonListFailureOnce: true });
  await page.goto("/lessons");
  await loginAs(page, "관리자");
  await expect(page.getByRole("alert")).toContainText("지금은 작업을 마칠 수 없어요. 잠시 후 다시 시도해 주세요.");
  await page.getByRole("button", { name: "다시 불러오기", exact: true }).click();
  await expect(page.getByRole("button", { name: /파이썬 기초 학습 순서/ })).toBeVisible();
});
