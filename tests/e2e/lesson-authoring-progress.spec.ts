import { openExerciseSettings, openPaper, pageTool } from "./support/lesson-authoring";
import { showReaderPane } from "./support/lesson-reader-pane";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("실행은 채점하지 않고 직접 제출한 결과와 진도를 새로고침 뒤에도 표시한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { constructorExample: true });
  await page.goto("/lessons?lesson=201");
  await loginAs(page, "샘플학생01");
  const runner = page.getByLabel("Python 코드 실행기").first();
  const guide = page.getByRole("button", { name: "해설", exact: true });
  await expect(guide).toHaveCount(0);
  const editor = runner.getByLabel("실행할 Python 코드");
  await editor.fill("");
  await editor.pressSequentially("if True:");
  await editor.press("Enter");
  await expect.poll(() => editor.locator(".cm-line").last().textContent()).toBe("    ");
  await editor.press("Tab");
  await expect.poll(() => editor.locator(".cm-line").last().textContent()).toBe("        ");
  await runner.getByLabel("실행할 Python 코드").fill("print('hello')");
  await runner.getByRole("button", { name: "실행", exact: true }).click();
  await expect(runner.getByLabel("터미널")).toContainText("실행을 마쳤습니다.");
  await expect(runner.getByLabel("제출 결과")).toHaveCount(0);
  await runner.getByRole("button", { name: "채점하기", exact: true }).click();
  await expect(runner.getByLabel("제출 결과")).toContainText("다시 풀기");
  await expect(guide).toBeVisible();
  await page.goto("/lessons");
  const card = page.getByRole("button", { name: /파이썬 기초 학습 순서/ });
  // 제출 기록만 있고 완료가 없으면 0%로 진행 중입니다. 진도를 못 불러온 상태와 구분합니다.
  await expect(page.getByRole("region", { name: "진행 중" })).toContainText("0/1챕터");
  await expect(card).toContainText("0%");
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await page.screenshot({ path: `test-results/student-progress-retry-${width}.png` });
  }
  await card.click();
  await page.getByRole("button", { name: /강의 시작|이어서 학습/ }).click();
  await expect(page).toHaveURL(/page=401/);
  await showReaderPane(page);
  await runner.getByLabel("실행할 Python 코드").fill("print(Student)");
  await expect(runner.getByRole("button", { name: "채점하기", exact: true })).toBeEnabled();
  await runner.getByRole("button", { name: "채점하기", exact: true }).click();
  await expect(runner.getByLabel("제출 결과")).toContainText("정답입니다.");
  await expect(page.getByRole("status", { name: "이 페이지의 실습을 통과했어요!" })).toBeVisible();
  await page.goto("/lessons");
  await expect(card).toContainText("25%");
  const resume = page.getByRole("region", { name: "이어서 학습" });
  await expect(resume).toContainText("파이썬 기초 학습 순서 · 객체지향: class와 object");
  await expect(resume).toContainText("2쪽 · 생성자와 self");
  await expect(resume).toContainText("1/4쪽 · 25% · 남은 3쪽");
  for (const width of [1280, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    const bar = resume.getByRole("progressbar");
    await expect(bar).toHaveAttribute("value", "1");
    await expect(bar).toHaveAttribute("max", "4");
    expect((await bar.boundingBox())!.width).toBeGreaterThan(120);
    expect((await resume.boundingBox())!.y).toBeLessThan((await card.boundingBox())!.y);
    await page.screenshot({ path: `test-results/resume-${width}.png` });
  }
  await resume.getByRole("button", { name: "이어서 학습", exact: true }).click();
  await expect(page).toHaveURL(/chapter=201.*page=402|page=402.*chapter=201/);
  await page.getByRole("button", { name: "목차 열기", exact: true }).click();
  const outline = page.getByLabel("교안 챕터와 페이지");
  const done = outline.getByRole("button", { name: /객체지향 완료/ });
  await expect(done).toHaveAttribute("data-outcome", "success");
  await expect(done.locator("svg")).toBeVisible();
  await expect(done.locator("..")).toHaveCSS("background-color", "rgb(228, 245, 235)");
  await expect(outline).not.toContainText("성적 제외");
  await page.screenshot({ path: "test-results/outline-390.png" });
  await page.keyboard.press("Escape");
  const complete = page.getByRole("button", { name: "읽기 완료", exact: true });
  const hint = page.getByText(/다 읽었다면/);
  await expect(complete).toHaveAccessibleDescription(/진도를 저장하세요/);
  for (const width of [1280, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
    await expect(complete).toBeInViewport();
    const box = (await complete.boundingBox())!;
    const text = (await hint.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.x).toBeGreaterThanOrEqual(12);
    if (width === 390) expect(text.y + text.height).toBeLessThanOrEqual(box.y);
    else expect(text.x + text.width).toBeLessThanOrEqual(box.x);
    await expect(page.getByRole("navigation", { name: "페이지 이동" })).toHaveAttribute("data-reading-pending", "true");
    await page.screenshot({ path: `test-results/reading-${width}.png` });
  }
  await complete.press("Enter");
  await expect(page.getByLabel("학습 상태")).toHaveText("페이지 완료");
  await expect(hint).toHaveCount(0);
  await page.getByRole("button", { name: "다음 페이지", exact: true }).click();
  await expect(page).toHaveURL(/page=403/);
  await complete.click();
  await expect(page.getByLabel("학습 상태")).toHaveText("페이지 완료");
  await page.getByRole("button", { name: "다음 페이지", exact: true }).click();
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page).toHaveURL(/page=404/);
  const openOutline = page.getByRole("button", { name: "목차 열기", exact: true });
  if (await openOutline.isVisible()) await openOutline.click();
  await expect(outline.locator("[data-completed]")).toHaveCount(3);
  await page.mouse.move(600, 400);
  await page.screenshot({ path: "test-results/outline-1280.png" });
  await page.getByRole("button", { name: "활동 완료", exact: true }).click();
  await page.getByRole("button", { name: "강의실 나가기", exact: true }).click();
  await expect(page.getByRole("region", { name: "이어서 학습" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "완료" })).toContainText("1챕터 모두 완료");
  await expect(card).toContainText("100%");
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await page.screenshot({ path: `test-results/student-progress-complete-${width}.png` });
  }
});

test("교안 홈에서 이어서 학습하면 완료한 페이지를 건너뛴다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { lastLessonPageSubmissionPending: true });
  await page.goto("/lessons?collection=601");
  await loginAs(page, "샘플학생01");
  await page.getByRole("button",{name:"이어서 학습",exact:true}).click();
  await expect(page).toHaveURL(/chapter=201&page=404/);
  await expect(page.getByRole("region", { name: "교안 설명" }).getByRole("heading", { name: "학생 관리 프로젝트", exact: true })).toBeVisible();
});

for (const width of [1280, 390]) test(`${width}px 교안 탭에서 테스트와 이미지를 편집해 Markdown·학생 본문에 보존한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/lessons?lesson=201");
  await loginAs(page, "관리자");
  const picture = await page.evaluate(() => {
    const canvas = document.createElement("canvas"); canvas.width = 640; canvas.height = 240;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#e4f5eb"; context.fillRect(0, 0, 640, 240);
    context.fillStyle = "#177046"; context.font = "28px sans-serif"; context.fillText("Python: input → print", 60, 130);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.route("**/api/v1/lesson-attachment-files/*/media", (route) => route.fulfill({ json: { url: "https://media.example/lesson.png", contentType: "image/png", expiresAt: "2099-01-01T00:00:00Z" } }));
  await page.route("https://media.example/lesson.png", (route) => route.fulfill({ contentType: "image/png", body: Buffer.from(picture, "base64") }));
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  // The click can return before React replaces the reader's edit button.
  // Wait for the editor before openPaper checks whether it needs to enter it.
  await expect(page.getByRole("button", { name: "보기 화면", exact: true })).toBeVisible();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();

  await openExerciseSettings(page);
  await page.getByRole("button", { name: /^채점 테스트/ }).click();
  await page.getByRole("button", { name: "테스트 추가", exact: true }).click();
  await page.getByLabel("Python 실습 1 테스트 2 입력").fill("Ada");
  await page.getByLabel("Python 실습 1 테스트 2 기대 출력").fill("Hello Ada");
  await page.getByRole("region", { name: "채점 테스트", exact:true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/grading-tabs-${width}.png` });
  // Finish the grading edit before autosave can disable the attachment submit
  // between Playwright's actionability check and its pointer event.
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  await pageTool(page, "첨부 자료");
  await page.getByRole("button", { name: "자료 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "자료 추가" });
  await dialog.getByLabel("자료 유형").selectOption("file");
  await dialog.getByLabel("자료명").fill("입력과 출력 설명");
  await dialog.getByLabel("파일 선택").setInputFiles({ name: "lesson.png", mimeType: "image/png", buffer: Buffer.from(picture, "base64") });
  await dialog.getByRole("button", { name: "추가", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("region", { name: "교안 본문 편집" }).getByRole("img", { name: "입력과 출력 설명" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("region", { name: "교안 본문 편집" }).getByRole("img", { name: "입력과 출력 설명" })).toBeVisible();
  await page.getByRole("tab", { name: "Markdown 편집", exact: true }).click();
  const markdown = page.getByRole("textbox", { name: "교안 Markdown", exact: true });
  await markdown.fill(`## 새 설명\n\n${await markdown.inputValue()}`);

  await openExerciseSettings(page);
  await expect(page.getByLabel("Python 실습 1 테스트 2 기대 출력")).toHaveValue("Hello Ada");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  const unit = (mock.getLessonMutations().at(-1)?.units as { contentBlocks: object[]; gradingRules: { blockId: string; tests: object[] }[] }[])[0];
  expect(unit.gradingRules[0]).toMatchObject({ blockId: "code-1" });
  expect(unit.gradingRules[0].tests).toHaveLength(2);
  expect(unit.contentBlocks).toContainEqual(expect.objectContaining({ type: "media", alt: "입력과 출력 설명" }));
  await page.getByRole("button", { name: "보기 화면", exact: true }).click();
  await expect(page.getByRole("img", { name: "입력과 출력 설명" })).toBeVisible();
  await page.getByRole("img", { name: "입력과 출력 설명" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/inline-media-${width}.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("학생은 튜터링 버튼 없이 실습 코드를 자동으로 불러온다", async ({ page }) => {
  await page.goto("/lessons?lesson=201"); await loginAs(page, "샘플학생01");
  await expect(page.getByRole("button", { name: /튜터링/ })).toHaveCount(0);
  await expect(page.getByText("코드 저장됨", { exact: true }).first()).toBeVisible();
});

test("업로드한 WebM은 본문 안에서 재생하고 자동으로 재생하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page);
  await page.goto("/lessons?lesson=201"); await loginAs(page, "관리자");
  const encoded = await page.evaluate(async () => {
    const canvas = document.createElement("canvas"); canvas.width = 64; canvas.height = 64;
    const context = canvas.getContext("2d")!; context.fillStyle = "#177046";
    const stream = canvas.captureStream(10); const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
    const chunks: Blob[] = [];
    const done = new Promise<string>((resolve) => { recorder.ondataavailable = (event) => chunks.push(event.data); recorder.onstop = async () => { const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer()); resolve(btoa(String.fromCharCode(...bytes))); stream.getTracks().forEach((track) => track.stop()); }; });
    recorder.start(); let frame = 0; const timer = setInterval(() => { context.fillStyle = frame++ % 2 ? "#177046" : "#e4f5eb"; context.fillRect(0, 0, 64, 64); }, 60); setTimeout(() => { clearInterval(timer); recorder.stop(); }, 800);
    return done;
  });
  await page.route("**/api/v1/lesson-attachment-files/*/media", (route) => route.fulfill({ json: { url: "https://media.example/demo.webm", contentType: "video/webm", expiresAt: "2099-01-01T00:00:00Z" } }));
  await page.route("https://media.example/demo.webm", (route) => route.fulfill({ contentType: "video/webm", body: Buffer.from(encoded, "base64") }));
  // This flow always starts in the reader. Wait for its edit action even on a cold load.
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await expect(page.getByRole("region", { name: "본문과 자료 편집", exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await pageTool(page, "첨부 자료"); await page.getByRole("button", { name: "자료 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "자료 추가" });
  await dialog.getByLabel("자료 유형").selectOption("file"); await dialog.getByLabel("자료명").fill("실습 영상");
  await dialog.getByLabel("파일 선택").setInputFiles({ name: "demo.webm", mimeType: "video/webm", buffer: Buffer.from(encoded, "base64") });
  await dialog.getByRole("button", { name: "추가", exact: true }).click(); await expect(dialog).toHaveCount(0);
  const video = page.getByRole("region", { name: "교안 본문 편집" }).getByLabel("실습 영상", { exact: true });
  await expect(video).toHaveAttribute("controls", ""); await expect(video).not.toHaveAttribute("autoplay", "");
  await expect.poll(() => video.evaluate((node) => (node as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2);
  await video.evaluate(async (node) => { const element = node as HTMLVideoElement; element.muted = true; await element.play(); });
  await expect.poll(() => video.evaluate((node) => (node as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
});
