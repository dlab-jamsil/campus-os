import { installLifecycleMock, lifecyclePeriod, lifecycleSnapshot } from "./support/student-lifecycle-fixture";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test.beforeEach(async ({ page }) => {
  // Already Saturday in Seoul, still Friday in UTC.
  await page.clock.setFixedTime(new Date("2026-08-21T17:00:00Z"));
});

test("퇴원일부터 회차에서 제외된 학생은 현재 반 명단에 남아 있어도 시간표에 표시하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { scheduleRoster: [] });
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "토요일", exact: true }).click();
  const card = page.getByRole("group", { name: "토요 파이썬 수업", exact: true });
  await expect(card).toContainText("0명");
  await expect(card).not.toContainText("샘플학생01");
  await card.getByRole("button", { name: "학생 명단 편집" }).click();
  await expect(card).toContainText("샘플학생01");
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px에서 오늘 시간과 강의실을 바꿔도 학기 칸과 다음 회차를 유지한다`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    await page.unroute("**/api/v1/**");
    const mock = await installAuthMock(page);
    await page.goto("/schedule");
    await loginAs(page, "관리자");
    await page.getByRole("tab", { name: "오늘 수업", exact: true }).click();
    await page.getByRole("button", { name: "토요 파이썬 강의실 수정" }).click();
    const form = page.getByRole("form", { name: "토요 파이썬 오늘 회차 편집" });
    await expect(form.getByLabel("강의실")).toBeFocused();
    await form.getByLabel("시작").fill("11:00");
    await form.getByLabel("종료").fill("10:00");
    await expect(form.getByRole("button", { name: "오늘만 저장" })).toBeDisabled();
    await form.getByLabel("종료").fill("12:30");
    await form.getByLabel("강의실").fill("LAB 2");
    const startBox = (await form.getByLabel("시작").boundingBox())!;
    const endBox = (await form.getByLabel("종료").boundingBox())!;
    expect(startBox.x + startBox.width).toBeLessThanOrEqual(endBox.x);
    await page.screenshot({ path: info.outputPath("today-editor.png") });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await form.getByLabel("강의실").press("Enter");
    await expect(page.getByRole("button", { name: "토요 파이썬 강의실 수정" })).toHaveText("LAB 2");
    expect(mock.getScheduleMutations()).toEqual([{ path: "/api/v1/academic/classes/46007/sessions/46009", body: {
      date: "2026-08-22", startsAt: "11:00", endsAt: "12:30", roomOverride: "LAB 2", version: 0, classVersion: 3,
    } }]);
    await page.getByRole("tab", { name: "요일 시간표", exact: true }).click();
    await page.getByRole("button", { name: "토요일", exact: true }).click();
    // 강사별 열에서는 카드에 학기 반 강의실을 표시한다(강의실별 열은 열 머리글이 강의실이다).
    if (viewport.width === 390) await page.getByRole("button", { name: "학기·보기 설정" }).click();
    await page.getByRole("button", { name: "강사별", exact: true }).click();
    if (viewport.width === 390) await page.keyboard.press("Escape");
    const card = page.getByRole("button").filter({ hasText: "토요 파이썬" });
    await expect(card).toHaveCount(1);
    await expect(card).toContainText("LAB 1");
    await page.getByRole("group", { name: "토요 파이썬 수업", exact: true }).getByRole("button").filter({ hasText: "토요 파이썬" }).click();
    await page.getByRole("button", { name: "학기 수업 편집", exact: true }).click();
    const term = page.getByRole("form", { name: "학기 수업 편집" });
    await expect(term.getByLabel("반 이름")).toBeFocused();
    await term.getByLabel("반 이름").fill("임시 이름");
    await term.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("semester-editor.png") });
    const field = await term.getByLabel("반 이름").boundingBox();
    expect(field!.x).toBeGreaterThanOrEqual(0);
    expect(field!.x + field!.width).toBeLessThanOrEqual(viewport.width);
    await term.getByLabel("반 이름").press("Escape");
    await page.getByRole("dialog", { name: "작성 중인 내용이 있어요" }).getByRole("button", { name: "닫기" }).click();
    await page.getByRole("complementary", { name: "학기 수업 패널" }).getByRole("button", { name: "닫기" }).click();
    await expect(page.getByRole("group", { name: "토요 파이썬 수업", exact: true }).getByRole("button").filter({ hasText: "토요 파이썬" })).toBeFocused();
    await page.getByRole("tab", { name: "월간 달력" }).click();
    await expect(page.getByRole("button", { name: "11:00 토요 파이썬 정규 수업 예정" })).toBeVisible();
    await expect(page.getByRole("button", { name: "10:00 토요 파이썬 정규 수업 휴강" })).toBeVisible();
  });
}

test("오늘 회차 저장 충돌과 화면 전환 취소는 입력을 보존한다", async ({ page }) => {
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "오늘 수업" }).click();
  await page.getByRole("button", { name: "토요 파이썬 강의실 수정" }).click();
  const form = page.getByRole("form", { name: /오늘 회차 편집/ });
  await form.getByLabel("강의실").fill("별관");
  await page.route("**/academic/classes/46007/sessions/46009", (route) => route.fulfill({ status: 409, json: {} }));
  await form.getByRole("button", { name: "오늘만 저장" }).click();
  await expect(form.getByRole("alert")).toBeVisible();
  await expect(form.getByLabel("강의실")).toHaveValue("별관");
  await page.getByRole("tab", { name: "요일 시간표" }).click();
  await page.getByRole("button", { name: "계속 작성" }).click();
  // A value assertion can pass behind the closing modal, which still owns Escape.
  await expect(page.getByRole("dialog", { name: "작성 중인 내용이 있어요" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "요일 시간표" })).toBeFocused();
  await expect(form.getByLabel("강의실")).toHaveValue("별관");
  await form.getByLabel("강의실").press("Escape");
  await expect(page.getByRole("button", { name: "토요 파이썬 강의실 수정" })).toHaveText("LAB 1");
});

test("강사의 오늘 시간표는 현재 담당 범위로 조회한다", async ({ page }) => {
  await page.goto("/schedule");
  await loginAs(page, "Young 강사");
  await page.getByRole("tab", { name: "오늘 수업" }).click();
  const today = page.getByRole("article", { name: "오늘 회차 시간표" });
  await expect(today.getByText("토요 파이썬")).toBeVisible();
  await expect(today.getByText("스크래치 프로젝트")).toHaveCount(0);
  await expect(today.getByRole("button", { name: /수정|편집/ })).toHaveCount(0);
  await expect(today.getByRole("button", { name: "토요 파이썬", exact: true })).toBeVisible();
});

test("같은 요일과 시간의 두 수업은 각자 학생 이름표를 담고 선택한 수업에서만 명단을 연다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { sameInstructorForSaturdayClasses: true });
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  for (const view of ["요일 시간표", "오늘 수업"]) {
    await page.getByRole("tab", { name: view, exact: true }).click();
    if (view === "요일 시간표") await page.getByRole("button", { name: "토요일", exact: true }).click();
    const python = page.getByRole("group", { name: "토요 파이썬 수업", exact: true });
    const scratch = page.getByRole("group", { name: "스크래치 프로젝트 수업", exact: true });
    await expect(python.getByText("샘플학생01", { exact: true })).toBeVisible();
    await expect(python.getByText("정서윤", { exact: true })).toHaveCount(0);
    await expect(scratch.getByText("샘플학생01", { exact: true })).toHaveCount(0);
    const name = scratch.getByText("정서윤", { exact: true });
    await expect(name.locator("..")).toHaveCSS("border-left-style", "solid");
    await expect(scratch).toHaveCSS("border-bottom-style", "solid");
    if (view === "요일 시간표") {
      expect((await python.boundingBox())!.x).toBe((await scratch.boundingBox())!.x);
    }
    await scratch.getByRole("button", { name: "학생 명단 편집" }).click();
    await scratch.getByRole("button", { name: "학생 추가", exact: true }).click();
    await expect(scratch.getByRole("combobox")).toBeFocused();
    await expect(python.getByRole("combobox")).toHaveCount(0);
    await scratch.getByRole("combobox").press("Escape");
    await expect(scratch.getByRole("button", { name: "학생 명단 편집" })).toBeFocused();
  }
});

for (const width of [390, 768, 1280]) test(width + "px 학생 칸에서 한글 조합, 동명이인 선택, 미등록 이름의 Enter 입력과 적용 범위를 구분한다", async ({ page }, info) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
  const writes: Array<{ path: string; body: Record<string, unknown> }> = [];
  await page.route("**/academic/classes/46007/enrollment-candidates?**", async (route) => {
    const query = new URL(route.request().url()).searchParams.get("query");
    const content = query === "김민준" ? [1, 2].map((n) => ({
      studentId: 30 + n, name: query, grade: "초" + n, timeConflict: false, activeEnrollments: [],
    })) : [];
    await route.fulfill({ json: { content, page: 0, size: 12, totalElements: content.length, totalPages: +Boolean(content.length), canCreateTemporary: Boolean(query && !content.length) } });
  });
  await page.route(/\/academic\/classes\/46007\/(temporary-students|sessions\/46009\/students\/\d+)$/, async (route) => {
    writes.push({ path: new URL(route.request().url()).pathname, body: route.request().postDataJSON() });
    await route.fulfill({ status: 204 });
  });
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "오늘 수업" }).click();
  await page.getByRole("group", { name: "토요 파이썬 수업", exact: true }).getByRole("button", { name: "학생 명단 편집" }).click();
  const editor = page.getByRole("group", { name: "토요 파이썬 학생 편집" });
  const add = editor.getByRole("button", { name: "학생 추가", exact: true });
  await add.click();
  const input = editor.getByRole("combobox");
  await expect(input).toBeFocused();
  await expect(editor.getByRole("button", { name: "오늘만" })).toHaveAttribute("aria-pressed", "true");
  await input.fill("김민준");
  await expect(editor.getByRole("option")).toHaveCount(2);
  await input.press("Enter");
  expect(writes).toHaveLength(0);
  await input.press("ArrowDown");
  await input.press("ArrowDown");
  await page.route("**/academic/classes/46007/sessions/46009/students/32", route =>
    route.fulfill({ status: 409, json: { message: "명단이 변경되었습니다." } }), { times: 1 });
  await input.press("Enter");
  await expect(editor.getByRole("alert")).toBeVisible();
  await expect(input).toHaveValue("김민준");
  await expect(editor.getByRole("option")).toHaveCount(2);
  await input.press("Enter");
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toEqual({ path: "/api/v1/academic/classes/46007/sessions/46009/students/32", body: { included: true } });
  await expect(editor.getByRole("listbox")).toHaveCount(0);
  await expect(add).toBeFocused();
  await page.screenshot({ path: info.outputPath("added-" + width + ".png") });
  await add.click();
  await expect(input).toHaveValue("");
  await input.fill("새원생");
  const option = editor.getByRole("option", { name: /새원생.*임시 원생으로 추가/ });
  await expect(option).toBeVisible();
  await input.dispatchEvent("keydown", { key: "Enter", isComposing: true, keyCode: 229 });
  expect(writes).toHaveLength(1);
  await input.press("Enter");
  await expect.poll(() => writes.length).toBe(2);
  expect(writes[1].body).toMatchObject({ name: "새원생", sessionId: 46009 });
  expect(writes[1].body).not.toHaveProperty("confirmNewStudent");
  await expect(add).toBeFocused();
  await editor.getByRole("button", { name: "정규 수강", exact: true }).click();
  await add.click();
  await input.fill("새정규");
  await input.press("Enter");
  await expect.poll(() => writes.length).toBe(3);
  expect(writes[2].body).toMatchObject({ name: "새정규", sessionId: null });
  await expect(add).toBeFocused();
  await add.press("Escape");
  await expect(editor).toHaveCount(0);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 명단에서 제외할 때 취소하거나 적용 범위를 확인하고 한 번만 저장한다`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    const writes: unknown[] = [];
    await page.route(/\/academic\/classes\/46007\/(sessions\/46009\/students\/4|enrollment-removals)$/, async route => {
      writes.push(route.request().postDataJSON());
      if (route.request().url().endsWith("enrollment-removals")) return route.fallback();
      await route.fulfill({ status: 204 });
    });
    await page.goto("/schedule");
    await loginAs(page, "관리자");
    await page.getByRole("tab", { name: "오늘 수업" }).click();
    const card = page.getByRole("group", { name: "토요 파이썬 수업", exact: true });
    await card.getByRole("button", { name: "학생 명단 편집" }).click();
    const dialog = page.getByRole("dialog");
    const today = card.getByRole("button", { name: /샘플학생01 초5 오늘 명단에서 제외/ });
    await today.click();
    await expect(dialog.getByRole("button", { name: "취소", exact: true })).toBeFocused();
    await expect(dialog).toContainText("정규 수강은 유지됩니다");
    await page.keyboard.press("Escape");
    await expect(today).toBeFocused();
    expect(writes).toEqual([]);
    await today.click();
    await dialog.getByRole("button", { name: "오늘만 제외" }).click();
    await expect.poll(() => writes).toEqual([{ included: false }]);
    await card.getByRole("button", { name: "정규 수강", exact: true }).click();
    const regular = card.getByRole("button", { name: /샘플학생01 초5 정규 수강에서 제외/ });
    await regular.click();
    await expect(dialog).toContainText("샘플학생01 초5");
    await expect(dialog).toContainText("토요 파이썬");
    await page.screenshot({ path: info.outputPath("roster-confirm.png") });
    await dialog.getByRole("button", { name: "취소", exact: true }).click();
    await expect(regular).toBeFocused();
    expect(writes).toHaveLength(1);
    await regular.click();
    await dialog.getByRole("button", { name: "정규 수강 종료", exact: true }).click();
    await expect.poll(() => writes.length).toBe(2);
    expect(writes[1]).toMatchObject({ source: { enrollmentId: 902, sourceVersion: 4 }, effectiveDate: "2026-08-22" });
  });
}

for (const width of [1280, 768, 390]) {
  test(`${width}px 퇴원생 동명 검색에서 재등록과 별개 임시 등록을 명시적으로 선택한다`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    const lifecycle = await installLifecycleMock(page, {
      ...lifecycleSnapshot(), status: "WITHDRAWN", enrollments: [],
      periods: [{ ...lifecyclePeriod, kind: "WITHDRAWAL", state: "ACTIVE", startDate: "2026-08-01", returnDate: null, holdSeat: false, enrollments: [] }],
    });
    const writes: Record<string, unknown>[] = [];
    await page.route("**/academic/classes/46007/enrollment-candidates?**", async (route) => {
      const name = new URL(route.request().url()).searchParams.get("query");
      const content = name === "동명학생" ? [{ studentId: 22, name, grade: "초5", timeConflict: false, activeEnrollments: [] }] : [];
      await route.fulfill({ json: {
        content, page: 0, size: 12, totalElements: content.length, totalPages: content.length, canCreateTemporary: false,
        withdrawnMatches: name ? [{ studentId: 4, name, grade: "초4" }] : [], canCreateSeparateTemporary: !content.length,
      } });
    });
    await page.route(/\/academic\/classes\/46007\/(temporary-students|sessions\/46009\/students\/\d+)$/, async (route) => {
      writes.push(route.request().postDataJSON());
      await route.fulfill({ status: 204 });
    });
    await page.goto("/schedule");
    await loginAs(page, "관리자");
    await page.getByRole("tab", { name: "오늘 수업" }).click();
    await page.getByRole("group", { name: "토요 파이썬 수업", exact: true }).getByRole("button", { name: "학생 명단 편집" }).click();
    const editor = page.getByRole("group", { name: "토요 파이썬 학생 편집" });
    await editor.getByRole("button", { name: "학생 추가", exact: true }).click();
    const input = editor.getByRole("combobox");
    const link = editor.getByRole("link", { name: /학생 정보에서 재등록/ });
    const separate = editor.getByRole("button", { name: "다른 학생으로 임시 등록" });
    await input.fill("동명학생");
    await input.press("Enter");
    await expect(link).toBeVisible();
    await expect(separate).toHaveCount(0);
    await expect(editor.getByRole("option")).toHaveAttribute("aria-selected", "false");
    await input.fill("샘플학생");
    await input.press("Enter");
    await expect(separate).toBeVisible();
    await input.press("Tab");
    await expect(link).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(separate).toBeFocused();
    await editor.evaluate(el => el.scrollIntoView({ block: "center" }));
    expect(await editor.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("withdrawn-" + width + ".png") });
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: "취소" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(separate).toBeFocused();
    expect(writes).toEqual([]);
    if (width === 768) {
      await link.press("Enter");
      await expect(page).toHaveURL(/students\?student=4&view=profile/);
      await page.getByRole("button", { name: "재등록", exact: true }).click();
      await expect(dialog).toContainText("종료된 수강");
      expect(lifecycle.requests).toEqual([]);
      return;
    }
    if (width === 390) await editor.getByRole("button", { name: "정규 수강", exact: true }).click();
    await separate.click();
    await expect(dialog).toContainText(width === 390 ? "정규 수강생" : "오늘 수업에만");
    await dialog.getByRole("button", { name: "임시 원생 추가" }).click();
    await expect(editor.getByRole("listbox")).toHaveCount(0);
    await expect(editor.getByRole("button", { name: "학생 추가", exact: true })).toBeFocused();
    expect(writes).toEqual([{ name: "샘플학생", sessionId: width === 390 ? null : 46009, confirmNewStudent: true, idempotencyKey: expect.any(String) }]);
  });
}
