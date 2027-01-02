import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";
import { curriculumSeed, installCurriculumBoardMock } from "./support/curriculum-board-fixture";
import { reviewCapture } from "./support/review-capture";

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 원본 연결과 동일 트랙 색·현재·다음·상세를 보존한다`, async ({ page }) => {
    await page.setViewportSize(viewport); await page.goto("/progress"); await loginAs(page, "샘플학생01");
    const graph = page.getByLabel("커리큘럼 연결 보드");
    await expect(graph.locator("[data-node]")).toHaveCount(11);
    await expect(graph.locator("[data-edge]")).toHaveCount(11);
    await expect(graph.locator('[data-edge="ais2-m4"]')).toHaveAttribute("data-dashed", "true");
    await expect(graph.locator('[data-edge="pas3-m4"]')).toHaveAttribute("d", /M .+ H .+/);
    const current = graph.locator('[data-node="pas1"]'), next = graph.locator('[data-node="pas2"]');
    await expect(current).toHaveCSS("background-color", "rgb(207, 214, 246)"); await expect(next).toHaveCSS("background-color", "rgb(207, 214, 246)");
    await expect(current).toHaveCSS("border-top-style", "solid"); await expect(next).toHaveCSS("border-top-style", "dashed");
    await expect(graph.locator('[data-node="intro"]')).toContainText("마침");
    const aiBox = (await graph.locator('[data-node="ais1"]').boundingBox())!, pyBox = (await current.boundingBox())!;
    if (viewport.width === 1280) { expect(aiBox.x).toBeCloseTo(pyBox.x, 0); expect(aiBox.y).toBeLessThan(pyBox.y); }
    else { expect(aiBox.y).toBeCloseTo(pyBox.y, 0); expect(aiBox.x + aiBox.width).toBeLessThan(pyBox.x); }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await graph.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: reviewCapture(`492-curriculum/student-${viewport.width}.png`), fullPage: true, animations: "disabled" });
    const trigger = page.getByRole("button", { name: "배우는 내용 보기", exact: true }); await trigger.focus(); await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Python AI Studio 1", exact: true });
    await expect(dialog.getByRole("heading", { name: "레벨업 조건" })).toBeVisible();
    await page.screenshot({ path: reviewCapture(`492-curriculum/detail-${viewport.width}.png`), animations: "disabled" });
    await page.keyboard.press("Escape"); await expect(trigger).toBeFocused();
  });
}

test("초안 저장 후 게시 전에는 게시본이 바뀌지 않고 확인 후에만 반영된다", async ({ page }) => {
  const mock = await installCurriculumBoardMock(page);
  await page.goto("/curriculum?node=pas1&edit=1"); await loginAs(page, "관리자");
  await page.getByLabel("과정 이름", { exact: true }).fill("Python AI Studio 1 개정");
  await expect(page.getByRole("button", { name: "게시", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "상세 미리보기" }).click(); await expect(page.getByRole("dialog", { name: "Python AI Studio 1 개정" })).toBeVisible(); await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await expect(page.getByText("초안을 저장했습니다.", { exact: false })).toBeVisible();
  expect(mock.getPublished()!.content.courses[3].title).toBe("Python AI Studio 1");
  await page.getByRole("button", { name: "게시", exact: true }).click();
  await page.getByRole("dialog", { name: "커리큘럼을 게시할까요?" }).getByRole("button", { name: "게시", exact: true }).click();
  await expect(page.getByText("커리큘럼을 게시했습니다.", { exact: true })).toBeVisible();
  expect(mock.getPublished()!.content.courses[3].title).toBe("Python AI Studio 1 개정");
  await page.reload(); await expect(page.getByLabel("과정 이름", { exact: true })).toHaveValue("Python AI Studio 1 개정");
  expect(mock.getWrites().map(w => w.path)).toEqual(["/api/v1/curriculum/draft", "/api/v1/curriculum/publish"]);
});

test("저장 충돌과 실패는 작성 내용과 게시본을 보존한다", async ({ page }) => {
  const mock = await installCurriculumBoardMock(page, { saveConflict: true });
  await page.goto("/curriculum?node=intro&edit=1"); await loginAs(page, "관리자");
  await page.getByLabel("과정 이름", { exact: true }).fill("수정한 입문"); await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("작성 내용은 유지됩니다"); await expect(page.getByLabel("과정 이름", { exact: true })).toHaveValue("수정한 입문");
  await expect(page.getByRole("button", { name: "게시", exact: true })).toBeDisabled(); expect(mock.getWrites()).toHaveLength(0);
  await page.getByRole("button", { name: "작성 내용 버리고 최신 초안 확인" }).click();
  await page.getByRole("dialog", { name: "작성 중인 내용이 있어요" }).getByRole("button", { name: "계속 작성" }).click();
  await expect(page.getByLabel("과정 이름", { exact: true })).toHaveValue("수정한 입문");
});

test("LMS 수업 연결은 numeric ID이며 화살표 편집과 과정 추가는 제공하지 않는다", async ({ page }) => {
  const mock = await installCurriculumBoardMock(page);
  await page.goto("/curriculum?node=intro&edit=1"); await loginAs(page, "관리자");
  const editor = page.getByRole("complementary", { name: "공통 입문 편집" });
  await editor.getByRole("button", { name: "연결", exact: true }).click(); await expect(editor.getByText("보드 위치와 화살표는 원본 구조를 유지합니다.")).toBeVisible();
  await expect(page.getByRole("button", { name: /과정 추가|트랙 추가|화살표 추가/ })).toHaveCount(0);
  await editor.getByRole("button", { name: "시간표", exact: true }).click(); await expect(editor.getByRole("checkbox", { name: /Python C1/ })).toBeDisabled();
  await page.goto("/curriculum?node=pas1&edit=1"); await page.getByRole("complementary").getByRole("button", { name: "시간표", exact: true }).click();
  await page.getByRole("checkbox", { name: /^Python C1 ·/ }).uncheck(); await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await expect.poll(() => mock.getWrites().length).toBe(1); expect(mock.getWrites()[0].body.bindings).toContainEqual({ nodeId: "pas1", courseIds: [], contestIds: [] });
  expect(mock.getWrites()[0].body).not.toHaveProperty("layout");
});

test("학생 배치 충돌 후 최신 revision으로 레벨업하고 기존 완료·이력을 유지한다", async ({ page }) => {
  const mock = await installCurriculumBoardMock(page, { placementConflict: true });
  await page.goto("/curriculum?view=placements"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "일괄 편집" }).click();
  await page.getByRole("checkbox", { name: "샘플학생01 선택" }).check(); await page.getByRole("button", { name: "단계·레벨업 배치" }).click();
  const dialog = page.getByRole("dialog", { name: "1명 학생 배치" });
  await dialog.getByRole("combobox", { name: "현재 과정", exact: true }).selectOption("pas2"); await dialog.getByRole("combobox", { name: "다음 과정", exact: true }).selectOption("pas3"); await dialog.getByLabel("이전 현재 과정을 마침으로 기록").check();
  await dialog.getByRole("button", { name: "배치 저장" }).click(); await expect(dialog.getByRole("alert")).toContainText("입력은 유지됩니다");
  await dialog.getByRole("button", { name: "최신 위치 확인" }).click(); await expect(dialog.getByRole("combobox", { name: "현재 과정", exact: true })).toHaveValue("pas2");
  await dialog.getByRole("button", { name: "배치 저장" }).click(); await expect(dialog).toBeHidden();
  expect(mock.getWrites().at(-1)?.body.items[0]).toMatchObject({ studentId: 4, placement: { revision: 1, currentNodeId: "pas2", nextNodeId: "pas3", completedNodeIds: ["intro", "ais1", "pas1"] } });
  await page.getByRole("button", { name: "위치·이력 보기" }).first().click(); await expect(page.getByRole("dialog", { name: "학생 위치·이력" })).toContainText("Python AI Studio 1 → Python AI Studio 2");
});

test("미게시와 조회 오류를 구분하고 학생 직접 편집 URL은 읽기만 제공한다", async ({ page }) => {
  await installCurriculumBoardMock(page, { unpublished: true }); await page.goto("/progress?node=pas1&edit=1"); await loginAs(page, "샘플학생01");
  await expect(page.getByText("아직 게시된 커리큘럼이 없습니다.", { exact: false })).toBeVisible(); await expect(page.getByRole("button", { name: "게시", exact: true })).toHaveCount(0);
  await installCurriculumBoardMock(page, { failPublished: true }); await page.reload(); await expect(page.getByRole("alert").first()).toBeVisible(); await expect(page.getByText("아직 게시된 커리큘럼이 없습니다.", { exact: false })).toHaveCount(0);
});

test("직원은 게시본만 조회하며 초안·게시 요청을 하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { capabilities: ["SCHEDULE_EDIT"] }); const mock = await installCurriculumBoardMock(page);
  await page.goto("/curriculum?node=pas1&edit=1"); await loginWithCredentials(page, "staff");
  await expect(page.getByRole("dialog", { name: "Python AI Studio 1", exact: true })).toBeVisible(); await expect(page.getByRole("button", { name: "과정 편집" })).toHaveCount(0);
  expect(mock.getReads()).not.toContain("/api/v1/curriculum/draft"); expect(mock.getWrites()).toEqual([]);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 긴 과정명과 관리자 편집·배치 패널이 화면 안에 있다`, async ({ page }) => {
    await page.setViewportSize(viewport); await installCurriculumBoardMock(page, { longTitle: true });
    await page.goto("/curriculum?node=pas1&edit=1"); await loginAs(page, "관리자");
    const field = page.getByLabel("과정 이름", { exact: true }); await field.scrollIntoViewIfNeeded();
    await expect(field).toHaveValue(/긴 한국어 과정/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: reviewCapture(`492-curriculum/editor-${viewport.width}.png`), animations: "disabled" });
    await page.goto("/curriculum?view=placements"); await expect(page.getByRole("button", { name: "샘플학생01 배치" })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: reviewCapture(`492-curriculum/placement-${viewport.width}.png`), animations: "disabled" });
    if (viewport.width === 390) {
      await page.getByRole("button", { name: "일괄 편집" }).click();
      await page.addStyleTag({ content: 'thead { letter-spacing: 0.2em; }' });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    }
  });
}

test("저장 500과 게시 409는 게시본과 입력을 보존한다", async ({ page }) => {
  const failed = await installCurriculumBoardMock(page, { saveFailure: true });
  await page.goto("/curriculum?node=pas1&edit=1"); await loginAs(page, "관리자");
  await page.getByLabel("과정 이름", { exact: true }).fill("실패 보존"); await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("저장하지 못했습니다"); expect(failed.getWrites()).toEqual([]);
  await expect(page.getByLabel("과정 이름", { exact: true })).toHaveValue("실패 보존");
  await installCurriculumBoardMock(page, { publishConflict: true }); await page.reload();
  await page.getByLabel("과정 이름", { exact: true }).fill("게시 충돌"); await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await page.getByRole("button", { name: "게시", exact: true }).click(); await page.getByRole("dialog", { name: "커리큘럼을 게시할까요?" }).getByRole("button", { name: "게시", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("다른 변경"); await expect(page.getByLabel("과정 이름", { exact: true })).toHaveValue("게시 충돌");
  await expect(page.getByText("커리큘럼을 게시했습니다.", { exact: true })).toHaveCount(0);
});

test("두 학생을 하나의 배치 요청으로 변경하고 단계 없는 과정은 null을 보낸다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { includeSecondStudent: true });
  const mock = await installCurriculumBoardMock(page);
  await page.goto("/curriculum?view=placements"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "일괄 편집" }).click();
  const boxes = page.getByRole("region", { name: "수강 현황", exact: true }).getByRole("checkbox");
  await expect(boxes).toHaveCount(2); await boxes.nth(0).check(); await boxes.nth(1).check();
  await page.getByRole("button", { name: "단계·레벨업 배치" }).click();
  const dialog = page.getByRole("dialog", { name: "2명 학생 배치" });
  await dialog.getByRole("combobox", { name: "현재 과정", exact: true }).selectOption("pas2");
  await expect(dialog.getByRole("combobox", { name: "현재 단계", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: "배치 저장" }).click(); await expect(dialog).toBeHidden();
  expect(mock.getWrites()).toHaveLength(1); expect(mock.getWrites()[0].body.items).toHaveLength(2);
  for (const item of mock.getWrites()[0].body.items) expect(item.placement).toMatchObject({ currentNodeId: "pas2", currentStageIndex: null, nextNodeId: null, completedNodeIds: ["intro"] });
});

test("상세·단계 안내를 미리 보고 공개 대회만 연결한다", async ({ page }) => {
  const mock = await installCurriculumBoardMock(page);
  await page.goto("/curriculum?node=intro&edit=1"); await loginAs(page, "관리자");
  const editor = page.getByRole("complementary", { name: "공통 입문 편집" });
  await editor.getByRole("button", { name: "상세", exact: true }).click();
  await editor.getByLabel("과정 안내", { exact: true }).fill("과정 전체 안내 문장");
  await editor.getByRole("button", { name: "상세 설명 추가", exact: true }).click(); await editor.getByLabel("상세 설명 1", { exact: true }).fill("추가한 상세 설명");
  await editor.getByRole("button", { name: "단계", exact: true }).click(); await editor.getByLabel("1단계 안내", { exact: true }).fill("첫 단계 안내 문장");
  await editor.getByRole("button", { name: "대회", exact: true }).click(); await editor.getByRole("checkbox", { name: "NYPC", exact: true }).check();
  await expect(editor.getByRole("checkbox", { name: "KOI 준비반", exact: true })).toHaveCount(0);
  await editor.getByRole("button", { name: "상세 미리보기" }).click();
  const dialog = page.getByRole("dialog", { name: "공통 입문", exact: true });
  await expect(dialog.getByText("과정 전체 안내 문장", { exact: true })).toBeVisible(); await expect(dialog.getByText("첫 단계 안내 문장", { exact: true })).toBeVisible(); await expect(dialog.getByText("추가한 상세 설명", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "연계 대회", exact: true }).click(); await expect(dialog.getByRole("link", { name: "공식 안내 보기" })).toHaveAttribute("href", "https://new.nypc.co.kr/ko/");
  await page.keyboard.press("Escape"); await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await expect.poll(() => mock.getWrites().length).toBe(1); expect(mock.getWrites()[0].body.bindings).toContainEqual({ nodeId: "intro", courseIds: [], contestIds: [1401] });
});

test("배치 표는 단계 시작·진단 기록을 보여 주고 미배치 학생을 행에서 바로 배치한다", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-03T03:00:00Z"));
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { includeSecondStudent: true });
  const position = (node: string | null, stage: number | null, next: string | null) => ({ currentNodeId: node, currentStageIndex: stage, nextNodeId: next, completedNodeIds: ["intro"] });
  const mock = await installCurriculumBoardMock(page, { placementsByStudent: {
    4: { revision: 2, currentStageIndex: 0, history: [
      { revision: 1, previous: position(null, null, null), current: position("pas1", 0, null), changedAt: "2026-11-02T01:00:00Z" },
      { revision: 2, previous: position("pas1", 0, null), current: position("pas1", 0, "pas2"), changedAt: "2026-11-20T01:00:00Z" },
    ] },
    5: { currentNodeId: null, currentStageIndex: null, nextNodeId: null, completedNodeIds: [], legacyCurrentStageId: null },
  } });
  await page.goto("/curriculum?view=placements"); await loginAs(page, "관리자");
  const table = page.getByRole("table", { name: "학생별 커리큘럼 위치와 진단 기록" });
  const placed = table.getByRole("row").filter({ hasText: "샘플학생01" });
  // 다음 과정만 바꾼 11/20 이력이 아니라 현재 단계로 옮긴 11/2가 단계 시작입니다.
  await expect(placed.getByRole("cell").nth(2)).toHaveText("11월 2일");
  await expect(placed.getByRole("cell").nth(3)).toContainText("Python 기초 진단");
  await expect(placed.getByRole("cell").nth(3).locator(".status-badge")).toHaveText("채점 완료");
  const unplacedRow = table.getByRole("row").filter({ hasText: "이서윤" });
  await expect(unplacedRow.getByRole("cell").nth(1)).toContainText("미배치");
  await expect(unplacedRow.getByRole("cell").nth(3)).toHaveText("진단 전");

  await unplacedRow.getByRole("button", { name: "이서윤 배치" }).focus(); await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "1명 학생 배치" });
  await dialog.getByRole("combobox", { name: "현재 과정", exact: true }).selectOption("pas1");
  await dialog.getByRole("button", { name: "배치 저장" }).click(); await expect(dialog).toBeHidden();
  expect(mock.getWrites().at(-1)?.body.items).toEqual([expect.objectContaining({ studentId: 5, placement: expect.objectContaining({ currentNodeId: "pas1" }) })]);
  await expect(page.getByRole("button", { name: "미배치 0명" })).toBeVisible();
  await expect(unplacedRow.getByRole("cell").nth(2)).toHaveText("12월 2일");
});

const concurrentCourses = { currentNodeId: null, enrolledNodeIds: ["ais1", "pas1"], nextNodeId: null, legacyCurrentStageId: null };
for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px 동시 수강 과정은 모두 현재 위치로 표시한다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await installCurriculumBoardMock(page, { placement: concurrentCourses });
    await page.goto("/progress"); await loginAs(page, "샘플학생01");
    const graph = page.getByLabel("커리큘럼 연결 보드");
    for (const id of concurrentCourses.enrolledNodeIds) {
      await expect(graph.locator(`[data-node="${id}"]`)).toContainText("지금");
    }
    await expect(page.getByText("아직 배정된 커리큘럼", { exact: false })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "배우는 내용 보기" })).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await graph.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(page.getByRole("region", { name: "지금 배우는 과정" })).toHaveCount(1);
    await page.getByRole("button", { name: "Python AI Studio 1 배우는 내용 보기" }).click();
    await expect(page.getByRole("dialog", { name: "Python AI Studio 1", exact: true })).toBeVisible();
  });
}

test("동시 수강 학생은 두 과정에서 검색되고 미배치에서 제외된다", async ({ page }) => {
  await installCurriculumBoardMock(page, { placementsByStudent: { 4: concurrentCourses } });
  await page.goto("/curriculum?view=placements"); await loginAs(page, "관리자");
  const row = page.getByRole("row").filter({ hasText: "샘플학생01" });
  const filter = page.getByRole("region", { name: "전체 배치 요약" });
  for (const id of concurrentCourses.enrolledNodeIds) {
    await filter.getByRole("button", { name: new RegExp("^" + curriculumSeed.content.courses.find((c: { id: string }) => c.id === id).title + " ") }).click();
    await expect(row).toContainText("Python AI Studio 1");
    await expect(row.getByText("수강 중", { exact: true })).toHaveCount(2);
  }
  await filter.getByRole("button", { name: /미배치/ }).click();
  await expect(page.getByText("조건에 맞는 학생이 없습니다.")).toBeVisible();
  await expect(row).toHaveCount(0);
});

test("학생 홈에서 동시 수강 과정을 순차 과정으로 오인하지 않는다", async ({ page }) => {
  await installCurriculumBoardMock(page, { placement: concurrentCourses });
  await page.goto("/dashboard"); await loginAs(page, "샘플학생01");
  const summary = page.getByLabel("지금 배우는 과정");
  await expect(summary.locator("strong")).toHaveCount(2);
  await expect(summary).toContainText("Python AI Studio 1");
});

test("직접 지정을 해제한 학생도 수강 중인 한 과정은 홈에 표시된다", async ({ page }) => {
  await installCurriculumBoardMock(page, { placement: { ...concurrentCourses, revision: 1, enrolledNodeIds: ["pas1"] } });
  await page.goto("/dashboard"); await loginAs(page, "샘플학생01");
  await expect(page.getByRole("list", { name: "학습 위치" }).locator("[aria-current=step]")).toContainText("Python AI Studio 1");
});
