import { showReaderPane } from "./support/lesson-reader-pane";
import { expect, test as base, type Page } from "@playwright/test";
import * as Y from "yjs";
import { installAuthMock, loginAs } from "./support/core-flow-fixture";
import { workspaceServer } from "./support/lesson-workspace-server";

type TutoringSession = { teacher: Page; student: Page; server: ReturnType<typeof workspaceServer> };

const test = base.extend<{ tutoring: TutoringSession }>({
  tutoring: async ({ browser }, use) => {
    const teacherContext = await browser.newContext(); const studentContext = await browser.newContext();
    try {
      const teacher = await teacherContext.newPage(); const student = await studentContext.newPage();
      await installAuthMock(teacher, { capabilities: ["MATERIALS_EDIT"], includeSecondStudent: true }); await installAuthMock(student);
      const server = workspaceServer();
      await server.install(teacher, () => ({ role: "INSTRUCTOR", accountId: 2 }));
      await server.install(student, () => ({ role: "STUDENT", accountId: 3, studentId: 4 }));
      const studentRequests: string[] = [];
      student.on("request", request => { if (request.url().includes("/lesson-tutoring/lessons/")) studentRequests.push(request.url()); });
      await use({ teacher, student, server });
      expect(studentRequests).toEqual([]);
    } finally {
      // Browser cleanup gets the fixture teardown budget, not the workflow's 30 seconds.
      await Promise.all([teacherContext.close(), studentContext.close()]);
    }
  },
});

const editorCode = (editor: ReturnType<Page["getByLabel"]>) => editor.evaluate(element => {
  const clone = element.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".cm-ySelectionCaret").forEach(node => node.remove());
  return [...clone.querySelectorAll(".cm-line")].map(line => line.textContent ?? "").join("\n");
});

const replaceCode = async (editor: ReturnType<Page["getByLabel"]>, code: string) => {
  await expect(editor).toHaveAttribute("contenteditable", "true");
  // Let CodeMirror select its document. DOM-based fill can include remote cursor widgets.
  await editor.press("ControlOrMeta+A");
  await editor.page().keyboard.insertText(code);
};

const savedStudentCode = (server: ReturnType<typeof workspaceServer>) => {
  const workspace = [...server.workspaces.values()].find(item => item.studentId === 4 && item.blockId === "code-1");
  const doc = new Y.Doc();
  try {
    for (const event of server.events.get(workspace?.id ?? "") ?? []) {
      if (event.type === "UPDATE") Y.applyUpdate(doc, Buffer.from(event.payload, "base64"));
    }
    return doc.getText("code").toString();
  } finally { doc.destroy(); }
};

const openStudentDraft = async ({ teacher, student, server }: TutoringSession) => {
  await student.goto("/lessons?lesson=201"); await loginAs(student, "샘플학생01");
  const studentRunner = student.getByLabel("Python 코드 실행기").first();
  const studentEditor = studentRunner.getByLabel("실행할 Python 코드");
  await expect(studentRunner.getByText("코드 저장됨", { exact: true })).toBeVisible();
  await expect(student.getByRole("button", { name: /튜터링/ })).toHaveCount(0);
  await replaceCode(studentEditor, 'print("학생 초안")');
  await expect(studentRunner.getByText("코드 저장됨", { exact: true })).toBeVisible();
  await expect.poll(() => savedStudentCode(server)).toBe('print("학생 초안")');
  await teacher.goto("/lessons?lesson=201"); await loginAs(teacher, "Young 강사");
  const teacherRunner = teacher.getByLabel("Python 코드 실행기").first();
  const teacherEditor = teacherRunner.getByLabel("실행할 Python 코드");
  await teacherRunner.getByRole("button", { name: "학생 코드 열기", exact: true }).click();
  await expect.poll(() => editorCode(teacherEditor)).toBe('print("학생 초안")');
  return { teacherRunner, teacherEditor, studentRunner, studentEditor };
};

const showMobileRunners = async ({ teacher, student }: TutoringSession) => {
  for (const page of [student, teacher]) {
    await page.setViewportSize({ width: 390, height: 844 });
    await showReaderPane(page);
  }
};

test("학생 자동 저장과 교사의 수정·학생별 코드 분리·원격 커서를 세 화면 크기에서 확인한다", async ({ tutoring }, testInfo) => {
  const { teacher, student } = tutoring;
  const { teacherRunner, teacherEditor, studentRunner, studentEditor } = await openStudentDraft(tutoring);
  const picker = teacherRunner.getByRole("combobox", { name: "코드를 볼 학생" });
  await picker.fill("이서");
  await expect(teacherRunner.getByRole("option")).toHaveCount(1);
  await picker.press("Enter");
  await expect(picker).toHaveValue(/이서윤/);
  await teacherRunner.getByRole("button", { name: "학생 코드 열기", exact: true }).click();
  await expect.poll(() => editorCode(teacherEditor)).not.toBe('print("학생 초안")');
  await replaceCode(teacherEditor, 'print("다른 학생")');
  await expect.poll(() => editorCode(studentEditor)).toBe('print("학생 초안")');
  await picker.press("ArrowUp");
  await picker.press("ArrowUp");
  await picker.press("Enter");
  await expect(picker).toHaveValue(/샘플학생01/);
  await teacherRunner.getByRole("button", { name: "학생 코드 열기", exact: true }).click();
  await expect.poll(() => editorCode(teacherEditor)).toBe('print("학생 초안")');
  await replaceCode(teacherEditor, 'print("선생님 수정")');
  await expect.poll(() => editorCode(studentEditor)).toBe('print("선생님 수정")');
  await teacherEditor.press("ArrowLeft");
  await expect(studentEditor.locator(".cm-ySelectionCaret").first()).toBeVisible();
  for (const width of [1280, 768, 390]) {
    await student.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await showReaderPane(student);
    await studentRunner.scrollIntoViewIfNeeded();
    await student.screenshot({ path: testInfo.outputPath(`student-code-${width}.png`) });
    expect(await student.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await teacher.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await showReaderPane(teacher);
    await teacherRunner.scrollIntoViewIfNeeded();
    await picker.click();
    await expect(teacherRunner.getByRole("option").last()).toBeInViewport();
    await teacher.screenshot({ path: testInfo.outputPath(`teacher-search-${width}.png`) });
    await picker.press("Escape");
    await teacher.screenshot({ path: testInfo.outputPath(`teacher-code-${width}.png`) });
    const back = teacherRunner.getByRole("button", { name: "교안 예제로 돌아가기" });
    const contrast = await back.evaluate(element => {
      const style = getComputedStyle(element);
      const lum = (color: string) => color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
      const a = lum(style.color), b = lum(style.backgroundColor); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
    const editorBox = await teacherEditor.boundingBox();
    const runnerBox = await teacherRunner.boundingBox();
    const run = teacherRunner.getByRole("button", { name: "실행", exact: true });
    const runBox = await run.boundingBox();
    // The editor shares the available height with live tutoring controls.
    expect(editorBox!.height).toBeGreaterThanOrEqual(140);
    expect(editorBox!.y + editorBox!.height).toBeLessThanOrEqual(runnerBox!.y + runnerBox!.height + 1);
    const output = teacherRunner.getByRole("region", { name: "실행 입력과 결과", exact: true });
    await output.scrollIntoViewIfNeeded();
    await expect(output.getByText("표준 입력이 필요해요")).toBeVisible();
    expect((await run.boundingBox())!.y).toBeCloseTo(runBox!.y, 0);
    expect(await teacher.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test("교안에서 같은 이름과 학년의 학생을 번호로 구분하고 키보드로 선택한다", async ({ page }) => {
  const roster = Array.from({ length: 18 }, (_, index) => ({
    studentId: 4 + index, name: index === 0 || index === 17 ? "예시학생" : `학생${index}`, grade: "초5",
  }));
  await installAuthMock(page, { capabilities: ["MATERIALS_EDIT"], scheduleRoster: [], tutoringStudents: roster });
  await page.goto("/lessons?lesson=201"); await loginAs(page, "Young 강사");
  const runner = page.getByLabel("Python 코드 실행기").first();
  const picker = runner.getByRole("combobox", { name: "코드를 볼 학생" });
  await expect(picker).toHaveValue(/학생 번호 4\)/);
  await picker.press("ArrowDown");
  await picker.press("End");
  await expect(runner.getByRole("option").last()).toBeInViewport();
  await picker.fill("없는학생");
  await expect(runner.getByText("일치하는 학생이 없습니다.")).toBeVisible();
  await picker.fill("예시학생");
  await expect(runner.getByRole("option")).toHaveCount(2);
  await picker.press("ArrowDown");
  await picker.press("Enter");
  await expect(picker).toHaveValue(/학생 번호 21\)/);
});

test("담당 학생 조회에 실패하면 다시 시도할 수 있고 빈 목록에서는 코드를 열지 않는다", async ({ page }) => {
  await installAuthMock(page, { capabilities: ["MATERIALS_EDIT"], tutoringStudents: [] });
  let fail = true;
  await page.route("**/lesson-tutoring/lessons/201/students", route => fail ? route.fulfill({ status: 503, json: {} }) : route.fallback());
  await page.goto("/lessons?lesson=201"); await loginAs(page, "Young 강사");
  const runner = page.getByLabel("Python 코드 실행기").first();
  const retry = runner.getByRole("button", { name: "학생 목록 다시 불러오기" });
  await expect(retry).toBeVisible();
  fail = false;
  await retry.click();
  await expect(runner.getByPlaceholder("담당 학생 없음")).toBeDisabled();
  await expect(runner.getByRole("button", { name: "학생 코드 열기" })).toBeDisabled();
});

test("학생 코드가 재접속·초기화·새로고침 뒤에도 동기화된다", async ({ tutoring }) => {
  const { student, server } = tutoring;
  const { teacherEditor, studentRunner, studentEditor } = await openStudentDraft(tutoring);
  await showMobileRunners(tutoring);
  await replaceCode(teacherEditor, 'print("선생님 수정")');
  await expect.poll(() => editorCode(studentEditor)).toBe('print("선생님 수정")');
  const workspace = [...server.workspaces.values()].find(item => item.studentId === 4 && item.blockId === "code-1")!;
  const connection = [...server.sockets].find(([, participant]) => participant.actor.role === "STUDENT" && participant.id === workspace.id)!;
  await connection[0].close({ code: 1012, reason: "restart" });
  // A pre-existing saved label alone does not prove that a new socket is connected.
  await expect.poll(() => [...server.sockets].some(([socket, participant]) => socket !== connection[0] && participant.id === connection[1].id && participant.actor.role === "STUDENT")).toBe(true);
  await expect(studentRunner.getByText(/코드 저장됨/)).toBeVisible({ timeout: 15000 });
  await expect.poll(() => editorCode(studentEditor)).toBe('print("선생님 수정")');
  await studentRunner.getByRole("button", { name: "초기화", exact: true }).click();
  await expect.poll(() => editorCode(studentEditor)).not.toBe('print("선생님 수정")');
  await expect.poll(() => editorCode(teacherEditor)).toBe(await editorCode(studentEditor));
  await studentEditor.press("ArrowRight");
  await expect(teacherEditor.locator(".cm-ySelectionCaret").first()).toBeVisible();
  await replaceCode(teacherEditor, 'print("선생님 수정")');
  await expect.poll(() => editorCode(studentEditor)).toBe('print("선생님 수정")');
  await expect.poll(() => savedStudentCode(server)).toBe('print("선생님 수정")');
  await student.reload();
  await expect.poll(() => editorCode(studentEditor)).toBe('print("선생님 수정")');
});

test("학생 부재 중 교사가 저장한 코드를 재입장 때 복원한다", async ({ tutoring }) => {
  const { student, server } = tutoring;
  const { teacherRunner, teacherEditor, studentRunner, studentEditor } = await openStudentDraft(tutoring);
  await showMobileRunners(tutoring);
  await replaceCode(teacherEditor, 'print("선생님 수정")');
  await expect.poll(() => editorCode(studentEditor)).toBe('print("선생님 수정")');
  await teacherRunner.getByRole("button", { name: "교안 예제로 돌아가기" }).click();
  await expect.poll(() => editorCode(studentEditor)).toBe('print("선생님 수정")');
  // Teacher can edit the persisted code while the student is on another page.
  await student.goto("/dashboard");
  await teacherRunner.getByRole("button", { name: "학생 코드 열기", exact: true }).click();
  await expect.poll(() => editorCode(teacherEditor)).toBe('print("선생님 수정")');
  await replaceCode(teacherEditor, 'print("다음 수업 안내")');
  await expect(teacherRunner.getByText("코드 저장됨", { exact: true })).toBeVisible();
  await expect.poll(() => savedStudentCode(server)).toBe('print("다음 수업 안내")');
  await student.goto("/lessons?lesson=201");
  await showReaderPane(student);
  await expect(studentRunner.getByRole("status").filter({ hasText: /^코드 저장됨/ })).toBeVisible();
  await expect.poll(() => editorCode(studentEditor)).toBe('print("다음 수업 안내")');
});

test("강사가 실시간 연결 전에 학생의 저장 코드를 읽고 연결 뒤 수정한다", async ({ tutoring }) => {
  const { teacher } = tutoring;
  let resume!: () => void; const waiting = new Promise<void>(resolve => { resume = resolve; });
  // Force a second page even with the short fixture history.
  await teacher.route("**/lesson-tutoring/sessions/*/events?afterRevision=0", route => {
    const id = new URL(route.request().url()).pathname.split("/").at(-2)!;
    return route.fulfill({ json: tutoring.server.events.get(id)!.slice(0, 1) });
  });
  await teacher.route("**/lesson-tutoring/sessions/*/tickets", async route => {
    await waiting;
    await route.fallback();
  });
  try {
    const { teacherRunner, teacherEditor, studentEditor } = await openStudentDraft(tutoring);
    await expect(teacherEditor).toHaveAttribute("contenteditable", "false");
    await expect(teacherRunner.getByRole("button", { name: "실행", exact: true })).toBeDisabled();
    await expect(teacherRunner.getByText(/읽기 전용/)).toBeVisible();
    await showMobileRunners(tutoring);
    await expect(teacherRunner.getByText(/읽기 전용/)).toBeVisible();
    expect(await teacher.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await replaceCode(studentEditor, 'print("연결 중 수정")');
    await expect.poll(() => savedStudentCode(tutoring.server)).toBe('print("연결 중 수정")');
    resume();
    await expect(teacherEditor).toHaveAttribute("contenteditable", "true");
    await expect.poll(() => editorCode(teacherEditor)).toBe('print("연결 중 수정")');
    await replaceCode(teacherEditor, 'print("강사 수정")');
    await expect.poll(() => editorCode(studentEditor)).toBe('print("강사 수정")');
  } finally { resume(); }
});

test("빈 이력과 조회 거부 시 이전 코드가 보이지 않고 실제 빈 코드는 열 수 있다", async ({ tutoring }) => {
  const { teacherRunner, teacherEditor, studentEditor } = await openStudentDraft(tutoring);
  await expect(teacherEditor).toHaveAttribute("contenteditable", "true");
  const reopen = teacherRunner.getByRole("button", { name: "학생 코드 열기", exact: true });
  const history = "**/lesson-tutoring/sessions/*/events?*";
  await tutoring.teacher.route(history, route => route.fulfill({ json: [] }), { times: 1 });
  await reopen.click();
  await expect(teacherRunner.getByText(/저장된 코드 이력을 확인하지 못했습니다/)).toBeVisible();
  expect(await editorCode(teacherEditor)).toBe("");
  await expect(teacherEditor).toHaveAttribute("contenteditable", "false");
  await tutoring.teacher.route("**/lesson-tutoring/sessions/*/tickets", route => route.fulfill({ status: 404, json: {} }), { times: 1 });
  await reopen.click();
  await expect(teacherRunner.getByText(/코드를 열 수 없습니다/)).toBeVisible();
  await expect.poll(() => editorCode(teacherEditor)).toBe("");
  await studentEditor.press("ControlOrMeta+A");
  await studentEditor.press("Backspace");
  await expect.poll(() => savedStudentCode(tutoring.server)).toBe("");
  await reopen.click();
  await expect(teacherEditor).toHaveAttribute("contenteditable", "true");
  expect(await editorCode(teacherEditor)).toBe("");
});

test("교안 예제로 돌아가면 실행 중이던 학생 코드의 콘솔 출력을 비운다", async ({ tutoring }) => {
  const { teacher } = tutoring;
  await teacher.route("**/api/v1/lesson-code-runtimes", route => route.fulfill({ json: [
    { version: "2026-09-01", language: "python", mode: "execution", available: true, interactive: true, failureCode: null, limits: {} },
  ] }));
  await teacher.route("**/api/v1/lessons/*/code-sessions", route => route.fulfill({ json: {
    ticket: "a".repeat(43), websocketPath: "/v1/lesson-code-sessions/ws", expiresInSeconds: 60,
  } }));
  await teacher.routeWebSocket("**/v1/lesson-code-sessions/ws", socket => {
    socket.send(JSON.stringify({ type: "ready", gui: false }));
    socket.send(JSON.stringify({ type: "stdout", text: "이전 코드 출력" }));
  });
  const { teacherRunner, teacherEditor } = await openStudentDraft(tutoring);
  await expect(teacherEditor).toHaveAttribute("contenteditable", "true");
  await teacherRunner.getByRole("button", { name: "실행", exact: true }).click();
  await expect(teacherRunner.getByLabel("터미널")).toContainText("이전 코드 출력");
  await teacherRunner.getByRole("button", { name: "교안 예제로 돌아가기" }).click();
  await expect(teacherRunner.getByLabel("터미널")).not.toContainText("이전 코드 출력");
  await expect(teacherRunner.getByRole("button", { name: "실행", exact: true })).toBeEnabled();
});
