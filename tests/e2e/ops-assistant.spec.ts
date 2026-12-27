import { expect, test, type Page } from "@playwright/test";

import { installAuthMock, loginAs } from "./support/core-flow-fixture";

async function setup(page: Page, mode = "on") {
  const calls: string[] = [];
  const card = (id: number) => ({
    id, status: "PROPOSED", tool: "propose_planned_absence", confirmLabel: "결석 예정 등록",
    title: "가상바다 학생을 결석 예정으로 등록할까요?",
    description: `파이썬 기초 · 가상 반 B · 1/15(금) ${id === 1 ? "14" : "16"}:00\n당일 출결 화면에 결석 예정으로 표시됩니다. 보강과 보호자 알림은 실제 결석을 기록할 때 생깁니다.`,
    expiresAt: new Date(Date.now() + 600000).toISOString(),
  });
  if (mode === "student") await installAuthMock(page);
  await page.route("**/api/v1/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split("/v1/")[1];
    const reply = (json: unknown, status = 200) => route.fulfill({ json, status });
    calls.push(path);
    if (mode === "student" && !path.startsWith("assistant/")) return route.fallback();
    if (path === "auth/login") return reply({ accessToken: "access", refreshToken: "refresh", tokenType: "Bearer", expiresIn: 3600, passwordChangeRequired: false });
    if (path === "accounts/me") return reply({ id: 1, campusId: 1, loginId: "admin", displayName: "캠퍼스 관리자", role: mode === "teacher" ? "INSTRUCTOR" : "ADMIN", status: "ACTIVE", capabilities: [], studentId: null, active: true, locked: false, temporaryPassword: false });
    if (path === "dashboard") return reply({ role: "ADMIN", date: "2026-08-25", classCount: 0, rosterCount: 0, checkedAttendanceCount: 0, lateCount: 0, absentCount: 0, notArrivedCount: 0, pendingMakeupCount: 0, unconfirmedOperationCount: 0 });
    if (path === "portfolio/review-queue") return reply({ items: [], total: 0, page: 0, size: 20 });
    if (path === "notifications" || path === "operation-logs") return reply({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, unreadCount: 0 });
    if (path === "assistant/status") return reply({ enabled: mode !== "off", noticeAcknowledged: mode !== "notice" });
    if (path === "ai-assist/status") return reply({ noticeVersion: 2 });
    if (path === "ai-assist/acknowledgement" || request.method() === "DELETE") return route.fulfill({ status: 204 });
    if (path === "assistant/conversations") return reply({ id: 1, expiresAt: card(1).expiresAt, turns: [] }, 201);
    if (path.endsWith("/messages")) {
      const turn = { id: 1, role: "ASSISTANT", createdAt: new Date().toISOString() };
      if (mode === "remove") return reply({ ...turn, text: "아래 내용을 확인해 주세요.", action: {
        ...card(1), tool: "propose_cancel_planned_absence", confirmLabel: "결석 예정 취소",
        title: "가상바다 학생의 결석 예정을 취소할까요?", description: "당일 출결 화면의 결석 예정 표시가 사라집니다.",
      } });
      if ((mode === "choice" || mode === "duplicate") && !request.postDataJSON().selection) return reply({ ...turn, text: "학생을 골라 주세요.", choices: { choiceSetId: "set", options: [{ optionKey: "a", label: "가상바다 · 초4" }, { optionKey: "b", label: mode === "duplicate" ? "가상바다 · 초4" : "가상바다 · 초5" }] } });
      if (mode === "ASSISTANT_LIMIT_EXCEEDED") return reply({ ...turn, text: "도우미 사용 한도를 넘었습니다. 출결 화면에서 처리해 주세요.", errorCode: mode, fallbackLink: "/attendance" });
      if (mode.startsWith("ASSISTANT_")) return reply({ ...turn, text: "출결 화면에서 확인해 주세요.", errorCode: mode, fallbackLink: "/attendance" });
      return reply({ ...turn, id: 2, text: "아래 내용을 확인해 주세요.", action: card(1) });
    }
    if (mode.startsWith("ACTION_") && /\/(cancel|confirm)$/.test(path)) {
      return reply({ code: "ASSISTANT_" + mode }, mode === "ACTION_FORBIDDEN" ? 403 : mode === "ACTION_NOT_FOUND" ? 404 : 409);
    }
    if (path.endsWith("/cancel")) return reply({ status: "CANCELLED" });
    if (path.endsWith("/confirm")) {
      if (mode === "expired") return reply({ code: "ASSISTANT_ACTION_EXPIRED" }, 410);
      if (mode === "choice" && path.includes("/1/")) return reply({ status: "STALE", newAction: card(2) }, 409);
      return reply({ status: "EXECUTED" });
    }
    return reply([]);
  });
  if (mode === "student") {
    await page.goto("/students?student=4&view=profile");
    await loginAs(page, "관리자");
    await expect.poll(() => calls.includes("attendance/planned-absences")).toBe(true);
  } else {
    await page.goto("/dashboard");
    await page.getByLabel("아이디", { exact: true }).fill("admin");
    await page.getByLabel("비밀번호", { exact: true }).fill("demo");
    await page.getByRole("button", { name: "로그인", exact: true }).click();
  }
  if (page.viewportSize()!.width < 900) await page.getByRole("button", { name: "메뉴 열기" }).click();
  const launch = page.getByRole("button", { name: "운영 도우미" });
  if (mode === "teacher" || mode === "off") {
    await expect(page.getByRole("navigation", { name: "페이지 탐색" })).toBeVisible();
    await expect(launch).toHaveCount(0);
    return calls;
  }
  await launch.click();
  if (mode === "notice") await page.getByRole("button", { name: "확인하고 시작" }).click();
  const input = page.getByLabel("도우미에게 질문");
  await input.fill(mode === "remove" ? "가상바다 1월 15일 결석 예정 취소해 줘" : "가상바다 1월 15일 결석 예정 등록해 줘");
  await input.press("Enter");
  return calls;
}

for (const width of [1280, 768, 390]) test(`운영 도우미 미리보기와 등록 ${width}`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 1280 ? 720 : 844 });
  const calls = await setup(page, "notice");
  const dialog = page.getByRole("dialog");
  const cancel = dialog.getByRole("button", { name: "취소" });
  await expect(cancel).toBeFocused();
  expect(calls.some(path => path.endsWith("/confirm"))).toBe(false);
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect((await cancel.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  if (process.env.CAPTURE_OPS) await page.screenshot({ path: `docs/reviews/236/${width}.png` });
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(dialog.getByText("결석 예정을 등록했습니다.", { exact: false })).toBeVisible();
  await dialog.getByRole("button", { name: "대화 삭제" }).click();
  await dialog.getByRole("button", { name: "삭제", exact: true }).click();
  await expect(dialog.getByText("학생 이름과 날짜를 함께 입력해 주세요.")).toBeVisible();
});

test("동명이인 선택 뒤 수업 변경 시 다시 확인", async ({ page }) => {
  const calls = await setup(page, "choice");
  const option = page.getByRole("button", { name: "가상바다 · 초5" });
  await option.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "결석 예정 등록" }).click();
  await expect(page.getByText(/16:00/)).toBeVisible();
  await expect(page.getByRole("button", { name: "취소", exact: true })).toBeFocused();
  expect(calls.filter(path => path.endsWith("/confirm"))).toHaveLength(1);
  await page.keyboard.press("Enter");
  await expect(page.getByText("요청을 취소했습니다.")).toBeVisible();
});

test("만료된 카드", async ({ page }) => {
  await setup(page, "expired");
  await page.getByRole("button", { name: "결석 예정 등록" }).click();
  await expect(page.getByText(/확인 시간이 지났습니다/)).toBeVisible();
});

for (const mode of ["off", "teacher"]) test(`미사용 계정 ${mode}`, async ({ page }) => {
  const calls = await setup(page, mode);
  expect(calls.includes("assistant/status")).toBe(mode === "off");
});

for (const mode of ["ASSISTANT_TIMEOUT", "ASSISTANT_LIMIT_EXCEEDED", "ASSISTANT_UNAVAILABLE"]) test(mode, async ({ page }) => {
  await setup(page, mode);
  if (mode === "ASSISTANT_LIMIT_EXCEEDED") {
    await expect(page.getByText(/사용 한도를 넘었습니다/)).toBeVisible();
    await expect(page.getByRole("button", { name: /다시 시도|결석 예정 등록/ })).toHaveCount(0);
  }
  await expect(page.getByRole("link", { name: "출결 보기" })).toHaveAttribute("href", "/attendance");
});

test("결석 예정 취소와 요청 취소를 구분", async ({ page }) => {
  const calls = await setup(page, "remove");
  await expect(page.getByRole("button", { name: "그대로 두기" })).toBeFocused();
  expect(calls.some(path => path.endsWith("/confirm"))).toBe(false);
  await page.getByRole("button", { name: "결석 예정 취소" }).click();
  await expect(page.getByText(/결석 예정을 취소했습니다/)).toBeVisible();
});

test("구분할 수 없는 동명이인은 직접 출결 확인으로 안내", async ({ page }) => {
  const calls = await setup(page, "duplicate");
  const options = page.getByRole("button", { name: "가상바다 · 초4" });
  await expect(options).toHaveCount(2);
  await expect(options.first()).toBeDisabled();
  await expect(options.last()).toBeDisabled();
  await expect(page.getByRole("link", { name: "출결 화면" })).toHaveAttribute("href", "/attendance");
  expect(calls.filter(path => path.endsWith("/messages"))).toHaveLength(1);
});

test("학생 상세에서 실행하면 결석 예정을 다시 조회", async ({ page }) => {
  const calls = await setup(page, "student");
  const reads = () => calls.filter(path => path === "attendance/planned-absences").length;
  const before = reads();
  await page.getByRole("dialog").getByRole("button", { name: "결석 예정 등록" }).click();
  await expect.poll(reads).toBeGreaterThan(before);
});

for (const [mode, message] of [
  ["ACTION_FORBIDDEN", "이 요청을 처리할 권한이 없습니다."],
  ["ACTION_NOT_FOUND", "요청을 찾을 수 없습니다."],
  ["ACTION_ALREADY_RESOLVED", "이미 처리된 요청입니다."],
]) for (const button of ["취소", "결석 예정 등록"]) test(mode + " " + button, async ({ page }) => {
  await setup(page, mode);
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: button }).click();
  await expect(dialog.getByText(message, { exact: false })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /취소|결석 예정 등록/ })).toHaveCount(0);
});

for (const code of ["ASSISTANT_DISABLED", "ASSISTANT_FORBIDDEN", "ASSISTANT_ACTION_FORBIDDEN"]) test("이전 미리보기를 다시 실행할 수 없음 " + code, async ({ page }) => {
  const calls = await setup(page);
  const dialog = page.getByRole("dialog");
  const register = dialog.getByRole("button", { name: "결석 예정 등록" });
  await expect(register).toBeVisible();
  let confirmations = 0;
  page.on("request", request => { if (request.url().endsWith("/confirm")) confirmations++; });
  const action = code === "ASSISTANT_ACTION_FORBIDDEN";
  await page.route(action ? "**/assistant/actions/*/confirm" : "**/assistant/conversations/*/messages",
    route => route.fulfill({ status: 403, json: { code } }));
  if (action) await register.click();
  else {
    const input = dialog.getByLabel("도우미에게 질문");
    await input.fill("다시 확인해 줘");
    await input.press("Enter");
  }
  await expect(dialog.getByRole("alert")).toContainText(code === "ASSISTANT_DISABLED" ? "꺼져 있습니다" : "권한이 없습니다");
  await expect(dialog.getByLabel("도우미에게 질문")).toHaveCount(0);
  await expect(register).toHaveCount(0);
  await dialog.getByRole("button", { name: "다시 확인" }).click();
  await expect.poll(() => calls.filter(path => path === "assistant/status").length).toBeGreaterThan(1);
  const launch = page.getByRole("button", { name: "운영 도우미" });
  await expect(dialog).toBeHidden();
  await launch.click();
  await expect(dialog.getByLabel("도우미에게 질문")).toBeVisible();
  await expect(dialog.getByText(/가상바다/)).toHaveCount(0);
  await expect(register).toHaveCount(0);
  expect(confirmations).toBe(action ? 1 : 0);
});

for (const stage of ["messages", "confirm", "timeout"]) test("재시도할 때 같은 요청 ID를 사용한다 " + stage, async ({ page }) => {
  const calls = await setup(page);
  const dialog = page.getByRole("dialog");
  const register = dialog.getByRole("button", { name: "결석 예정 등록" });
  await expect(register).toBeVisible();
  const bodies: Record<string, string>[] = [];
  const message = stage !== "confirm";
  if (stage === "timeout") await page.clock.install();
  await page.route("**/assistant/**/" + (message ? "messages" : "confirm"), async route => {
    bodies.push(route.request().postDataJSON());
    if (bodies.length === 1 && stage === "timeout") {
      await page.clock.fastForward(31_000);
      return route.abort();
    }
    if (bodies.length === 1) return route.fulfill({ status: 409, json: {
      code: message ? "ASSISTANT_TURN_IN_PROGRESS" : "ASSISTANT_CONFIRM_RETRY",
    } });
    return route.fulfill({ json: message
      ? { id: 3, role: "ASSISTANT", text: "확인했습니다.", createdAt: new Date().toISOString() }
      : { status: "EXECUTED" } });
  });
  if (message) {
    const input = dialog.getByLabel("도우미에게 질문");
    await input.fill("출결 확인");
    await input.press("Enter");
  } else await register.click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  if (stage === "timeout") await expect(dialog.getByRole("alert")).toContainText("응답 시간이 초과되었습니다.");
  await (message ? dialog.getByRole("button", { name: "다시 시도" }) : register).click();
  await expect(dialog.getByText(message ? "확인했습니다." : "결석 예정을 등록했습니다.")).toBeVisible();
  expect(bodies).toHaveLength(2);
  expect(bodies[0][message ? "clientMessageId" : "clientRequestId"]).toBeTruthy();
  expect(bodies[1]).toEqual(bodies[0]);
  expect(calls.filter(path => path === "assistant/conversations")).toHaveLength(1);
});
