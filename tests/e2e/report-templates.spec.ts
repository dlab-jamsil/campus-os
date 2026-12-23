import { expect, test, type Page } from "@playwright/test";
import { installReportTemplateApi, loginAs } from "./support/report-template-fixture";

async function openTemplates(page: Page, query = "?tab=report-templates", tab = "리포트 템플릿") {
  await page.goto(`/settings${query}`);
  await loginAs(page);
  await expect(page.getByRole("tab", { name: tab, exact: true })).toHaveAttribute("aria-selected", "true");
}

const blocks = (page: Page) => page.getByRole("list", { name: /블록 순서/ }).locator(":scope > li");

test("관리자는 초안 블록을 고쳐 저장하고 게시한 뒤 새 버전을 만든다", async ({ page }) => {
  const mock = await installReportTemplateApi(page);
  await openTemplates(page, "?tab=report-templates&template=102");

  await expect(page.getByRole("heading", { name: "중간 리포트 시안", level: 2 })).toBeVisible();
  await expect(blocks(page)).toHaveCount(4);
  await expect(page.getByRole("button", { name: "게시", exact: true })).toBeEnabled();

  await page.getByRole("button", { name: "잘한 점 블록 위로 옮기기" }).click();
  await expect(blocks(page).nth(1)).toContainText("잘한 점");
  await expect(page.getByRole("button", { name: "잘한 점 블록 위로 옮기기" })).toBeFocused();
  await page.getByRole("button", { name: "출결 블록 설정 펼치기" }).click();
  await page.getByRole("textbox", { name: "라벨" }).fill("이번 기간 출결");
  await page.getByLabel("도움말").fill("결석이 많으면 사유를 함께 적어 주세요.");
  await expect(page.getByRole("button", { name: "게시", exact: true })).toBeDisabled();
  await expect(page.getByText("초안을 저장한 뒤 게시할 수 있어요.", { exact: false })).toBeVisible();

  await page.getByRole("button", { name: "초안 저장" }).click();
  await expect(page.getByText("초안을 저장했어요.")).toBeVisible();
  const save = mock.requests.find((request) => request.method === "PUT");
  expect(save?.body).toMatchObject({ version: 3, schema: { schemaVersion: 1 } });
  const sent = (save?.body as { schema: { sections: { key: string; label: string; help?: string; config: object }[] } }).schema.sections;
  expect(sent.map((section) => section.key)).toEqual(["attendance", "strengths", "goalScores", "internalNote"]);
  expect(sent[0]).toMatchObject({ label: "이번 기간 출결", help: "결석이 많으면 사유를 함께 적어 주세요.", config: {} });

  await page.getByRole("button", { name: "게시", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "v2를 게시할까요?" });
  await expect(dialog).toContainText("이미 만든 리포트는 바뀌지 않아요");
  await expect(dialog.getByRole("button", { name: "취소" })).toBeFocused();
  await dialog.getByRole("button", { name: "게시" }).click();
  await expect(page.getByText("v2를 게시했어요.")).toBeVisible();
  expect(mock.requests.find((request) => request.path.endsWith("/publish"))?.body).toEqual({ revision: 2, expectedVersion: 4 });

  await expect(page.getByLabel("보는 버전")).toHaveValue("2");
  await expect(page.getByText("게시한 버전은 고칠 수 없어요.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "이번 기간 출결 블록 내용 접기" })).toBeVisible();
  await expect(blocks(page).first()).toContainText("결석이 많으면 사유를 함께 적어 주세요.");
  await expect(page.getByRole("textbox", { name: "라벨" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /블록 위로 옮기기/ })).toHaveCount(0);

  await page.getByRole("button", { name: "새 버전 만들기" }).click();
  await expect(page.getByText("v3 초안을 만들었어요.")).toBeVisible();
  await expect(page.getByLabel("보는 버전")).toHaveValue("draft");
  await expect(page.getByRole("list", { name: "v3 초안 블록 순서" })).toBeVisible();
  await expect(page.getByRole("region", { name: "버전 이력" }).getByRole("listitem")).toHaveCount(3);
});

const draftSections = (mock: Awaited<ReturnType<typeof installReportTemplateApi>>, id = 102) =>
  mock.templates().find((template) => template.id === id)!.versions.find((version) => version.status === "DRAFT")!.schema.sections;

test("끝에 공백이 있는 라벨도 저장하면 바로 게시할 수 있다", async ({ page }) => {
  const mock = await installReportTemplateApi(page);
  await openTemplates(page, "?tab=report-templates&template=102");
  await page.getByRole("button", { name: "출결 블록 설정 펼치기" }).click();
  await page.getByRole("textbox", { name: "라벨" }).fill("출결 요약 ");
  await expect(page.getByLabel("보는 버전").locator("option:checked")).toHaveText("v2 초안 (저장 안 함)");

  await page.getByRole("button", { name: "초안 저장" }).click();
  await expect(page.getByText("초안을 저장했어요.")).toBeVisible();
  expect(draftSections(mock)[0].label).toBe("출결 요약");
  await expect(page.getByLabel("보는 버전").locator("option:checked")).toHaveText("v2 초안");
  await expect(page.getByRole("button", { name: "게시", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "게시", exact: true })).toHaveClass(/primary-button/);
  await expect(page.getByRole("button", { name: "초안 저장" })).toHaveClass(/ghost-button/);
  await expect(page.getByText("초안을 저장한 뒤 게시할 수 있어요.", { exact: false })).toHaveCount(0);
});

test("목표 평가 블록을 더해 저장하면 설정 키 순서가 바뀌어 돌아와도 게시할 수 있다", async ({ page }) => {
  const mock = await installReportTemplateApi(page);
  await openTemplates(page, "?tab=report-templates&template=101");
  await page.getByRole("button", { name: "새 버전 만들기" }).click();
  await expect(page.getByText("v2 초안을 만들었어요.")).toBeVisible();

  await page.getByLabel("추가할 블록").selectOption({ label: "목표 평가" });
  await page.getByRole("button", { name: "블록 추가" }).click();
  await page.getByLabel("추가할 블록").selectOption({ label: "잘한 점" });
  await page.getByRole("button", { name: "블록 추가" }).click();
  await expect(page.getByRole("button", { name: "초안 저장" })).toHaveClass(/primary-button/);
  await page.getByRole("button", { name: "초안 저장" }).click();
  await expect(page.getByText("초안을 저장했어요.")).toBeVisible();

  const sent = (mock.requests.filter((request) => request.method === "PUT").at(-1)?.body as { schema: { sections: { config: object }[] } }).schema.sections;
  const stored = draftSections(mock, 101);
  expect(Object.keys(sent.at(-2)!.config)).toEqual(["scale", "passLevel", "showAuto"]);
  expect(Object.keys(stored.at(-2)!.config)).toEqual(["scale", "showAuto", "passLevel"]);

  await expect(page.getByLabel("보는 버전").locator("option:checked")).toHaveText("v2 초안");
  await page.getByRole("button", { name: "게시", exact: true }).click();
  await page.getByRole("dialog", { name: "v2를 게시할까요?" }).getByRole("button", { name: "게시" }).click();
  await expect(page.getByText("v2를 게시했어요.")).toBeVisible();
  await expect(page.getByLabel("보는 버전")).toHaveValue("2");
});

test("다른 관리자가 보관한 템플릿은 저장을 멈추고 이유를 알린다", async ({ page }) => {
  await installReportTemplateApi(page, { archiveBeforeSaveOnce: true });
  await openTemplates(page, "?tab=report-templates&template=102");
  await page.getByRole("button", { name: "출결 블록 설정 펼치기" }).click();
  await page.getByRole("textbox", { name: "라벨" }).fill("출결 요약");
  await page.getByRole("button", { name: "초안 저장" }).click();

  await expect(page.getByRole("alert")).toContainText("다른 관리자가 이 템플릿을 보관해서 고친 내용을 저장할 수 없어요.");
  await expect(page.getByText("보관한 템플릿이라 고칠 수 없어요.")).toBeVisible();
  await expect(page.getByRole("button", { name: "초안 저장" })).toHaveCount(0);
  await page.getByRole("tab", { name: "캠퍼스 운영", exact: true }).click();
  await expect(page.getByRole("tab", { name: "캠퍼스 운영", exact: true })).toHaveAttribute("aria-selected", "true");
});

test("블록을 더하고 비운 라벨은 저장 전에 해당 입력칸에서 안내한다", async ({ page }) => {
  const mock = await installReportTemplateApi(page);
  await openTemplates(page, "?tab=report-templates&template=102");

  await page.getByLabel("추가할 블록").selectOption({ label: "학습 지표" });
  await page.getByRole("button", { name: "블록 추가" }).click();
  await expect(blocks(page)).toHaveCount(5);
  const label = blocks(page).nth(4).getByRole("textbox", { name: "라벨" });
  await expect(label).toBeFocused();
  await expect(label).toHaveValue("학습 지표");
  await page.getByLabel("문제 정답률").check();

  await page.getByRole("button", { name: "내부 메모 블록 설정 펼치기" }).click();
  await expect(blocks(page).nth(3).getByRole("checkbox", { name: "보호자 화면에 보여 줘요" })).toBeDisabled();

  await label.fill("   ");
  await page.getByRole("button", { name: "초안 저장" }).click();
  await expect(page.getByRole("alert")).toContainText("확인할 블록이 1개 있어요");
  await expect(label).toBeFocused();
  await expect(label).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("라벨을 입력해 주세요.")).toBeVisible();
  expect(mock.requests.filter((request) => request.method === "PUT")).toHaveLength(0);

  await label.fill("학습 지표 요약");
  await page.getByRole("button", { name: "미리보기" }).click();
  const preview = page.getByRole("dialog", { name: "보호자에게 보이는 모습" });
  await expect(preview.getByRole("heading", { name: "학습 지표 요약" })).toBeVisible();
  await expect(preview.getByText("문제 정답률")).toBeVisible();
  await expect(preview.getByRole("region", { name: "보호자에게 보이지 않는 블록" })).toContainText("내부 메모");
  await preview.getByRole("button", { name: "닫기" }).click();

  await page.getByRole("button", { name: "초안 저장" }).click();
  await expect(page.getByText("초안을 저장했어요.")).toBeVisible();
  const sections = (mock.requests.find((request) => request.method === "PUT")?.body as { schema: { sections: { key: string; type: string; config: object }[] } }).schema.sections;
  expect(sections.at(-1)).toMatchObject({ key: "metrics", type: "METRICS", label: "학습 지표 요약", config: { metrics: ["ATTENDANCE", "LESSON_PROGRESS", "LESSON_ACCURACY"] } });
});

test("다른 관리자가 먼저 저장하면 작성 내용을 남기고 다시 저장할 수 있다", async ({ page }) => {
  const mock = await installReportTemplateApi(page, { conflictOnSaveOnce: true });
  await openTemplates(page, "?tab=report-templates&template=102");

  await page.getByRole("button", { name: "목표 평가 블록 설정 펼치기" }).click();
  await page.getByRole("textbox", { name: "라벨" }).fill("목표별 도달 정도");
  await page.getByRole("button", { name: "초안 저장" }).click();
  await expect(page.getByRole("alert")).toContainText("다른 관리자가 먼저 이 템플릿을 바꿨어요. 고친 내용은 남아 있어요.");
  await expect(page.getByRole("textbox", { name: "라벨" })).toHaveValue("목표별 도달 정도");
  await expect(page.getByText("초안을 저장했어요.")).toHaveCount(0);

  await page.getByRole("button", { name: "초안 저장" }).click();
  await expect(page.getByText("초안을 저장했어요.")).toBeVisible();
  const puts = mock.requests.filter((request) => request.method === "PUT");
  expect((puts.at(-1)?.body as { version: number }).version).toBe(4);
});

test("서버가 거절한 블록 값은 해당 블록을 열어 표시한다", async ({ page }) => {
  await installReportTemplateApi(page, { invalidLabelOnSaveOnce: true });
  await openTemplates(page, "?tab=report-templates&template=102");
  await page.getByRole("button", { name: "출결 블록 설정 펼치기" }).click();
  await page.getByRole("textbox", { name: "라벨" }).fill("출결 요약");
  await page.getByRole("button", { name: "출결 요약 블록 설정 접기" }).click();
  await page.getByRole("button", { name: "초안 저장" }).click();

  await expect(page.getByRole("alert")).toContainText("저장할 수 없는 값이 있어요");
  const goal = blocks(page).nth(1);
  await expect(goal).toContainText("확인 필요");
  await expect(goal.getByRole("textbox", { name: "라벨" })).toBeFocused();
  await expect(goal.getByText("이 값을 확인해 주세요.")).toBeVisible();
  await expect(page.getByText("schema.sections", { exact: false })).toHaveCount(0);
});

test("새 템플릿을 예시 구성으로 만들면 그 초안을 연다", async ({ page }) => {
  const mock = await installReportTemplateApi(page);
  await openTemplates(page);
  await expect(page.getByRole("heading", { name: "중간 리포트 시안", level: 2 })).toBeVisible();

  await page.getByRole("button", { name: "새 템플릿" }).click();
  const dialog = page.getByRole("dialog", { name: "새 리포트 템플릿" });
  await dialog.getByRole("button", { name: "초안 만들기" }).click();
  await expect(dialog.getByText("템플릿 이름을 입력해 주세요.")).toBeVisible();
  await dialog.getByLabel("이름").fill("학기 초 안내");
  await dialog.getByLabel("리포트 유형").selectOption("BEGINNING");
  await expect(dialog.getByText("수업 소개, 학습 목표, 글 입력, 내부 메모")).toBeVisible();
  await dialog.getByRole("button", { name: "초안 만들기" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "학기 초 안내", level: 2 })).toBeVisible();
  await expect(page).toHaveURL(/template=200/);
  await expect(blocks(page)).toHaveCount(4);
  const created = mock.requests.find((request) => request.method === "POST" && request.path === "/report-templates")?.body as { phase: string; schema: { sections: { type: string; parentVisible: boolean }[] } };
  expect(created.phase).toBe("BEGINNING");
  expect(created.schema.sections.map((section) => section.type)).toEqual(["CLASS_INTRO", "GOAL_LIST", "TEXT", "INTERNAL_NOTE"]);
  expect(created.schema.sections.at(-1)?.parentVisible).toBe(false);
});

test("저장하지 않은 초안은 다른 템플릿·탭으로 옮길 때 확인한다", async ({ page }) => {
  await installReportTemplateApi(page);
  await openTemplates(page, "?tab=report-templates&template=102");
  await page.getByRole("button", { name: "출결 블록 설정 펼치기" }).click();
  await page.getByRole("textbox", { name: "라벨" }).fill("작성 중인 라벨");

  await page.getByRole("link", { name: /마무리 기본/ }).click();
  const guard = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
  await expect(guard).toBeVisible();
  await guard.getByRole("button", { name: "계속 작성" }).click();
  await expect(page.getByRole("textbox", { name: "라벨" })).toHaveValue("작성 중인 라벨");
  await expect(page.getByRole("textbox", { name: "라벨" })).toBeFocused();

  await page.getByRole("tab", { name: "리포트 적용 범위" }).click();
  await expect(guard).toBeVisible();
  await guard.getByRole("button", { name: "이동하기" }).click();
  await expect(page.getByRole("tab", { name: "리포트 적용 범위" })).toHaveAttribute("aria-selected", "true");
  await page.goBack();
  await expect(page.getByRole("heading", { name: "중간 리포트 시안", level: 2 })).toBeVisible();
  await expect(blocks(page).first()).toContainText("출결");
});

test("관리자는 유형별 캠퍼스 기본과 과정 지정 템플릿을 저장하고 충돌 시 고친 내용을 지킨다", async ({ page }) => {
  const mock = await installReportTemplateApi(page, { bindingsConflictOnce: true });
  await openTemplates(page, "?tab=report-bindings", "리포트 적용 범위");

  const middle = page.getByRole("region", { name: "중간" });
  await expect(page.getByRole("region", { name: "학기 초" })).toContainText("게시한 학기 초 템플릿이 없어요.");
  await middle.getByLabel("캠퍼스 기본").selectOption({ label: "중간 리포트 시안 (게시 v1)" });
  const ending = page.getByRole("region", { name: "마무리" });
  await expect(ending.getByLabel("캠퍼스 기본")).toHaveValue("101");
  await ending.getByRole("button", { name: "마무리 과정 지정 추가" }).click();
  await page.getByRole("button", { name: "적용 범위 저장" }).click();
  await expect(ending.getByText("과정을 골라 주세요.")).toBeVisible();
  await expect(ending.getByRole("combobox", { name: "과정", exact: true })).toBeFocused();
  await expect(ending.getByRole("combobox", { name: "과정", exact: true }).locator("option")).toHaveText(["과정 선택", "Python C1", "스크래치 기초"]);
  await ending.getByRole("combobox", { name: "과정", exact: true }).selectOption({ label: "Python C1" });
  await ending.getByRole("combobox", { name: "템플릿", exact: true }).selectOption("101");

  await page.getByRole("button", { name: "적용 범위 저장" }).click();
  await expect(page.getByRole("alert")).toContainText("다른 관리자가 먼저 적용 범위를 바꿨어요. 고친 내용은 남아 있어요.");
  await expect(middle.getByLabel("캠퍼스 기본")).toHaveValue("102");
  await page.getByRole("button", { name: "적용 범위 저장" }).click();
  await expect(page.getByText("적용 범위를 저장했어요.")).toBeVisible();
  expect(mock.bindings()).toEqual({ version: 2, bindings: [
    { phase: "MIDDLE", courseId: null, templateId: 102 },
    { phase: "ENDING", courseId: null, templateId: 101 },
    { phase: "ENDING", courseId: 71, templateId: 101 },
  ] });
  await expect(page.getByRole("button", { name: "적용 범위 저장" })).toBeDisabled();
});

test("저장하는 사이 없어진 과정을 지정하면 다시 고르도록 안내한다", async ({ page }) => {
  const mock = await installReportTemplateApi(page, { removeCourseBeforeBindingsSave: 72 });
  await openTemplates(page, "?tab=report-bindings", "리포트 적용 범위");
  const ending = page.getByRole("region", { name: "마무리" });
  await ending.getByRole("button", { name: "마무리 과정 지정 추가" }).click();
  await ending.getByRole("combobox", { name: "과정", exact: true }).selectOption({ label: "스크래치 기초" });
  await ending.getByRole("combobox", { name: "템플릿", exact: true }).selectOption("101");
  await page.getByRole("button", { name: "적용 범위 저장" }).click();

  await expect(page.getByRole("alert")).toContainText("지정한 템플릿이나 과정을 찾지 못했어요.");
  await expect(ending.getByRole("combobox", { name: "과정", exact: true })).toHaveValue("72");
  expect(mock.bindings().version).toBe(0);
});

test("390px에서 템플릿이 없으면 안내를 새 템플릿 버튼보다 먼저 보인다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installReportTemplateApi(page, { empty: true });
  await openTemplates(page);
  const intro = page.getByRole("heading", { name: "아직 리포트 템플릿이 없어요" });
  const create = page.getByRole("button", { name: "새 템플릿" });
  await expect(intro).toBeVisible();
  await expect(page.getByText("아직 없어요.", { exact: true })).toHaveCount(0);
  expect((await intro.boundingBox())!.y).toBeLessThan((await create.boundingBox())!.y);
});

test("390px에서 적용 범위 저장은 화면 아래에 붙고 과정 지정 행은 빼기 버튼과 한 묶음이다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installReportTemplateApi(page);
  await openTemplates(page, "?tab=report-bindings", "리포트 적용 범위");
  const save = page.getByRole("button", { name: "적용 범위 저장" });
  const ending = page.getByRole("region", { name: "마무리" });
  await ending.getByRole("button", { name: "마무리 과정 지정 추가" }).click();
  await page.getByRole("region", { name: "학기 초" }).scrollIntoViewIfNeeded();
  await expect(save).toBeInViewport();
  const saveBox = (await save.boundingBox())!;
  expect(saveBox.y + saveBox.height).toBeLessThanOrEqual(844);
  const row = ending.getByRole("listitem").first();
  const remove = ending.getByRole("button", { name: /과정 지정 빼기/ });
  const rowBox = (await row.boundingBox())!;
  const removeBox = (await remove.boundingBox())!;
  const templateBox = (await ending.getByRole("combobox", { name: "템플릿", exact: true }).boundingBox())!;
  expect(removeBox.x + removeBox.width).toBeLessThanOrEqual(rowBox.x + rowBox.width);
  expect(templateBox.y + templateBox.height).toBeLessThanOrEqual(rowBox.y + rowBox.height);
});

test("강사는 설정과 리포트 템플릿 화면에 들어갈 수 없다", async ({ page }) => {
  const mock = await installReportTemplateApi(page, { role: "INSTRUCTOR" });
  await page.goto("/settings?tab=report-templates");
  await loginAs(page, "young");
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("link", { name: "설정" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "리포트 템플릿" })).toHaveCount(0);
  expect(mock.requests).toHaveLength(0);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px에서 편집기 조작 높이와 가로 넘침을 지킨다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await installReportTemplateApi(page);
    await openTemplates(page, "?tab=report-templates&template=102");
    await page.getByRole("button", { name: "목표 평가 블록 설정 펼치기" }).click();
    const min = viewport.width <= 900 ? 44 : 40;
    for (const control of [
      page.getByRole("button", { name: "초안 저장" }),
      page.getByRole("button", { name: "게시", exact: true }),
      page.getByRole("button", { name: "미리보기" }),
      page.getByLabel("보는 버전"),
      page.getByRole("button", { name: "목표 평가 블록 아래로 옮기기" }),
      page.getByRole("button", { name: "블록 추가" }),
      page.getByLabel("도달로 볼 단계"),
    ]) {
      const box = await control.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(min);
    }
    const save = await page.getByRole("button", { name: "초안 저장" }).boundingBox();
    const publish = await page.getByRole("button", { name: "게시", exact: true }).boundingBox();
    expect(Math.abs((save?.y ?? 0) - (publish?.y ?? 0))).toBeLessThanOrEqual(1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    if (viewport.width <= 900) {
      await expect(page.getByRole("navigation", { name: "리포트 템플릿 목록" })).toBeHidden();
      await page.getByRole("button", { name: "템플릿 목록으로" }).click();
      await expect(page.getByRole("navigation", { name: "리포트 템플릿 목록" })).toBeVisible();
    } else {
      await expect(page.getByRole("button", { name: "템플릿 목록으로" })).toBeHidden();
    }
  });
}
