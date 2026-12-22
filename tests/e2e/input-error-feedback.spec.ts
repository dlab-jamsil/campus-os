import { openExerciseSettings, openPaper, pageTool } from "./support/lesson-authoring";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import type { Page } from "@playwright/test";

async function openEditor(page: Page) {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click(); return mock;
}

for (const width of [1280, 768, 390]) test(`${width}px 빈 본문을 오류 표시나 형식 검사 없이 저장한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  const mock = await openEditor(page);
  const body = page.getByRole("region", { name: "교안 본문 편집", exact: true });
  await body.getByLabel("추가할 블록").selectOption("paragraph");
  const input = body.getByLabel("본문 내용", { exact: true }).last(); await input.fill(" \n ");
  const historyLength = await page.evaluate(() => history.length);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  expect(mock.getLessonMutations().at(-1)).toMatchObject({ savedUnitId: 401, unit: { contentBlocks: expect.arrayContaining([expect.objectContaining({ type: "paragraph", text: " \n " })]) } });
  await expect(input).not.toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("button", { name: "형식 확인", exact: true })).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(await page.evaluate(() => history.length)).toBe(historyLength);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test("새 페이지의 빈 제목·문제·보기·정답을 챕터와 함께 저장한다", async ({ page }) => {
  const mock = await openEditor(page);
  await pageTool(page, "챕터 설정");
  await page.getByLabel("챕터명", { exact: true }).fill("");
  await page.getByRole("button", {name:"완료",exact:true}).click();
  await pageTool(page, "페이지 추가");
  await page.getByLabel("페이지 제목", { exact: true }).fill("");

  await openExerciseSettings(page);
  await page.getByRole("button", { name: "문제 추가", exact: true }).click();
  await page.getByRole("button", { name: "객관식 추가", exact: true }).click();
  await page.getByLabel("보기 1 내용", { exact: true }).fill("");
  await page.getByLabel("보기 2 내용", { exact: true }).fill("");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  expect(mock.getLessonMutations()).toEqual(expect.arrayContaining([expect.objectContaining({ title: "" })]));
  expect(mock.getLessonMutations().at(-1)?.units).toEqual(expect.arrayContaining([expect.objectContaining({ title: "", answerRules: null, contentBlocks: expect.arrayContaining([expect.objectContaining({ type: "question", prompt: "", choices: ["", ""] })]) })]));
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("서버 실패는 닫을 수 있고 수정·재시도 성공·화면 재진입에 남지 않는다", async ({ page }) => {
  await openEditor(page); let fail = true;
  await page.getByLabel("페이지 제목", { exact: true }).fill("실패 테스트 제목");
  await page.route("**/api/v1/lessons/201/units/*", route => route.request().method() === "PUT" && fail ? route.fulfill({ status: 500, json: { message: "internal" } }) : route.fallback());
  await page.getByRole("button", { name: "저장", exact: true }).click();
  const dismiss = page.getByRole("button", { name: "알림 닫기", exact: true });
  await expect(dismiss).toBeVisible(); await dismiss.click(); await expect(dismiss).toHaveCount(0);
  await page.getByRole("button", { name: "다시 저장", exact: true }).click(); await expect(dismiss).toBeVisible();
  const title = page.getByLabel("페이지 제목", { exact: true }); await title.fill("수정한 제목");
  await expect(dismiss).toHaveCount(0); await expect(page.getByText("아직 저장되지 않았어요. 작성한 내용은 이 화면에 남아 있어요.", { exact: true })).toHaveCount(0);
  fail = false; await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("챕터를 저장했습니다.", { exact: true })).toBeVisible();
  await page.goto("/lessons?collection=601"); await expect(dismiss).toHaveCount(0);
});

test("예상하지 못한 400도 토스트 하나로 안내하고 이전 입력을 보존한다", async ({ page }) => {
  await openEditor(page);
  await page.route("**/api/v1/lessons/201/units/*", route => route.request().method() === "PUT" ? route.fulfill({ status: 400, json: { code: "CONTENT_BLOCKS_INVALID", message: "private server detail" } }) : route.fallback());
  await page.getByLabel("페이지 제목", { exact: true }).fill("작성 내용 유지");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("article").filter({ has: page.getByLabel("페이지 제목", { exact: true }) }).getByRole("alert")).toContainText("입력한 내용을 확인");
  await expect(page.getByRole("button", { name: "알림 닫기" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(1);
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("작성 내용 유지");
  await expect(page.getByText("private server detail")).toHaveCount(0);
});

test("수업 추가 400은 모달 안에서 안내하고 수정·닫기·재열기 후 지운다", async ({ page }) => {
  await page.goto("/schedule"); await loginAs(page, "관리자");
  await page.route("**/api/v1/academic/classes", route => route.request().method() === "POST" ? route.fulfill({ status: 400, json: { code: "INVALID_REQUEST" } }) : route.fallback());
  await page.getByRole("button", { name: "수업 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "새 수업 추가" });
  await dialog.getByLabel("반 이름").fill("새 수업");
  await dialog.getByRole("button", { name: "수업 추가" }).click();
  await expect(dialog.getByRole("alert")).toContainText("입력한 내용을 확인해 주세요");
  await expect(page.getByRole("button", { name: "알림 닫기" })).toHaveCount(0);
  await dialog.getByLabel("반 이름").fill("고친 수업"); await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(dialog.getByLabel("반 이름")).toHaveValue("고친 수업");
  await dialog.getByRole("button", { name: "수업 추가" }).click(); await expect(dialog.getByRole("alert")).toBeVisible();
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await page.getByRole("dialog", { name: "작성 중인 내용이 있어요" }).getByRole("button", { name: "닫기", exact: true }).click();
  await page.getByRole("button", { name: "수업 추가", exact: true }).click(); await expect(dialog.getByRole("alert")).toHaveCount(0);
});

test("창을 닫은 뒤 도착한 실패는 새 창의 오류가 되지 않는다", async ({ page }) => {
  await page.goto("/schedule"); await loginAs(page, "관리자");
  let release!: () => void; const delayed = new Promise<void>(resolve => { release = resolve; });
  let started = false;
  await page.route("**/api/v1/academic/classes", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    started = true; await delayed; await route.fulfill({ status: 500, json: { code: "SERVER_ERROR" } });
  });
  await page.getByRole("button", { name: "수업 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "새 수업 추가" }); await dialog.getByLabel("반 이름").fill("지연 수업");
  await dialog.getByRole("button", { name: "수업 추가" }).click(); await expect.poll(() => started).toBe(true);
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await page.getByRole("dialog", { name: "작성 중인 내용이 있어요" }).getByRole("button", { name: "닫기", exact: true }).click();
  const response = page.waitForResponse(r => r.url().endsWith("/academic/classes") && r.status() === 500); release(); await response;
  await page.getByRole("button", { name: "수업 추가", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "수업 추가", exact: true })).toBeVisible();
  await expect(dialog.getByRole("alert")).toHaveCount(0); await expect(page.getByRole("button", { name: "알림 닫기" })).toHaveCount(0);
});


test("다른 페이지가 비어 있어도 현재 페이지의 저장과 위치를 유지한다", async ({ page }) => {
  const mock = await openEditor(page);
  await page.getByLabel("본문 내용", { exact: true }).fill("");
  await page.getByRole("combobox", { name: "페이지 선택", exact: true }).selectOption({ index: 1 });
  await page.getByLabel("페이지 제목", { exact: true }).fill("다음에 작성할 페이지");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect.poll(() => mock.getLessonMutations().filter(item => item.savedUnitId === 401 || item.savedUnitId === 402).length).toBeGreaterThanOrEqual(2);
  await expect(page).toHaveURL(/page=402/);
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("다음에 작성할 페이지");
  expect(mock.getLessonMutations().some(item => item.savedUnitId === 401)).toBe(true);
  expect(mock.getLessonMutations().some(item => item.savedUnitId === 402)).toBe(true);
});

for (const width of [1280, 768, 390]) test(`${width}px 연결 실패는 작성 내용을 유지하고 화면을 밀지 않는 토스트로 안내한다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  await openEditor(page); await page.clock.install();
  await page.getByLabel("페이지 제목", { exact: true }).fill("연결 후 다시 저장할 제목");
  await page.route("**/api/v1/lessons/201/units/*", route => route.request().method() === "PUT" ? route.abort("internetdisconnected") : route.fallback());
  await page.getByRole("button", { name: "저장", exact: true }).click();
  const close = page.getByRole("button", { name: "알림 닫기", exact: true }); const toast = close.locator("..");
  await expect(page.getByRole("alert")).toHaveCount(1);
  await expect(toast.getByRole("alert")).toContainText("연결하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.");
  await expect(toast.getByRole("alert")).toContainText("작성 내용은 그대로 남아 있습니다.");
  expect(await toast.evaluate(element => getComputedStyle(element).position)).toBe("fixed");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByLabel("페이지 제목", { exact: true })).toHaveValue("연결 후 다시 저장할 제목");
  await page.mouse.move(0, 0); await page.clock.fastForward(20000); await expect(close).toHaveCount(0);
  await page.getByRole("button", { name: "저장 오류 확인", exact: true }).click(); await close.focus();
  const box = (await toast.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width);
  expect(box.y).toBeGreaterThanOrEqual(0); expect(box.y + box.height).toBeLessThanOrEqual(width === 390 ? 844 : 720);
  await page.screenshot({ path: `.impeccable/review/error-toast-${width}.png`, animations: "disabled" });
  await close.focus(); await page.keyboard.press("Enter"); await expect(close).toHaveCount(0);
});

test("수업 시각이 비면 요청 전에 안내하고 서버 실패도 열린 창에서만 보여 준다", async ({ page }) => {
  await page.goto("/schedule"); await loginAs(page, "관리자"); let requests = 0;
  await page.route("**/api/v1/academic/classes", route => {
    if (route.request().method() !== "POST") return route.fallback();
    requests++; return route.fulfill({ status: 500, json: { message: "internal error" } });
  });
  await page.getByRole("button", { name: "수업 추가", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "새 수업 추가" });
  await dialog.getByLabel("반 이름").fill("새 수업"); const time = dialog.getByLabel("시작 시각"); await time.fill("");
  await expect(time).toHaveAccessibleDescription("수업을 시작할 시각을 입력해 주세요.");
  await expect(dialog.getByRole("button", { name: "수업 추가", exact: true })).toBeDisabled(); expect(requests).toBe(0);
  await time.fill("10:00"); await dialog.getByRole("button", { name: "수업 추가", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("지금은 작업을 마칠 수 없어요. 잠시 후 다시 시도해 주세요.");
  await expect(page.getByRole("button", { name: "알림 닫기" })).toHaveCount(0);
  await expect(dialog.getByLabel("반 이름")).toHaveValue("새 수업"); expect(requests).toBe(1);
});

test("Markdown의 빈 코드는 허용하고 크기 제한은 파일과 페이지를 알려 준다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&view=import"); await loginAs(page, "관리자");
  await page.getByLabel("Markdown 파일 선택", { exact: true }).setInputFiles({ name: "검토.md", mimeType: "text/markdown", buffer: Buffer.from("# 검토\n## 첫 페이지\n```python\n\n```\n## 둘째 페이지\n" + "x".repeat(100001)) });
  await expect(page.getByText(/코드를 입력해 주세요/)).toHaveCount(0);
  await expect(page.getByText("페이지 2 · 본문을 100,000자 이내로 입력해 주세요.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "1개 챕터 등록", exact: true })).toBeDisabled(); expect(mock.getLessonMutations()).toHaveLength(0);
});

test("Markdown 문제는 가져오기 미리보기에서 정답을 지정한 뒤 등록한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&view=import"); await loginAs(page, "관리자");
  const source = '# 문제\n:::question\n{"id":"q","type":"question","kind":"choice","prompt":"출력 함수는?","choices":["print","input"],"required":true}\n:::';
  await page.getByLabel("Markdown 파일 선택", { exact: true }).setInputFiles({ name: "문제.md", mimeType: "text/markdown", buffer: Buffer.from(source) });
  await expect(page.getByRole("button", { name: "1개 챕터 등록", exact: true })).toBeEnabled();
  const answer = page.getByLabel("출력 함수는? 정답", { exact: true }); await expect(answer).not.toHaveAttribute("aria-invalid", "true");
  await answer.selectOption("print");
  for (const width of [1280, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 }); await answer.scrollIntoViewIfNeeded();
    const radio = page.getByRole("radio").first(); const label = radio.locator("..");
    const inputBox = (await radio.boundingBox())!; const labelBox = (await label.boundingBox())!;
    expect(inputBox.width).toBeLessThan(24); expect(inputBox.x - labelBox.x).toBeLessThanOrEqual(8);
    await page.screenshot({ path: `.impeccable/review/import-answers-${width}.png`, animations: "disabled" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  }
  await page.getByRole("button", { name: "1개 챕터 등록", exact: true }).click();
  await expect(page.getByText("1/1개 챕터 등록", { exact: true })).toBeVisible();
  expect(mock.getLessonMutations()[0].units).toEqual(expect.arrayContaining([expect.objectContaining({ answerRules: [{ blockId: "q", acceptedAnswers: ["print"], caseSensitive: false }] })]));
});


test("Markdown의 빈 챕터명·코드나 문제를 정답 없이 초안으로 등록한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&view=import"); await loginAs(page, "관리자");
  const source = '# 초안\n```python\n\n```\n:::question\n{"id":"q","type":"question","kind":"choice","prompt":"","choices":["",""],"required":true}\n:::';
  await page.getByLabel("Markdown 파일 선택", { exact: true }).setInputFiles({ name: "초안.md", mimeType: "text/markdown", buffer: Buffer.from(source) });
  await page.getByLabel("가져올 챕터명", { exact: true }).fill("");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "1개 챕터 등록", exact: true }).click();
  await expect(page.getByText("1/1개 챕터 등록", { exact: true })).toBeVisible();
  expect(mock.getLessonMutations().at(-1)).toMatchObject({ title: "", units: expect.arrayContaining([expect.objectContaining({ answerRules: null, contentBlocks: expect.arrayContaining([
    expect.objectContaining({ type: "code", code: "" }), expect.objectContaining({ type: "question", prompt: "", choices: ["", ""] }),
  ]) })]) });
});
