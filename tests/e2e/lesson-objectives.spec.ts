import type { Page } from "@playwright/test";
import { objectiveHandler } from "../api/fixtures/objectives";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

const objectiveRoute = /\/v1\/(academic\/courses|lesson-collections)\/\d+\/objectives(?:[/?]|$)/;

async function installObjectives(page: Page) {
  const handle = objectiveHandler();
  const saves: unknown[] = [];
  await page.route(objectiveRoute, route => {
    const request = route.request();
    if (request.method() === "PUT") saves.push(request.postDataJSON());
    return route.fulfill(handle(new URL(request.url()), request.method(), request.postData()));
  });
  // 다른 사용자의 저장을 흉내 냅니다.
  const saveAsOther = (items: unknown[]) => {
    const url = new URL("http://mock/api/v1/lesson-collections/601/objectives");
    const current = handle(url, "GET").json as { version: number | null };
    return handle(url, "PUT", JSON.stringify({ version: current.version, items }));
  };
  return { saves, saveAsOther };
}

async function openObjectives(page: Page) {
  await page.goto("/lessons?collection=601"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "평가지표", exact: true }).click();
  await expect(page).toHaveURL(/tab=objectives/);
  return page.getByRole("region", { name: "평가지표", exact: true });
}

test("평가지표를 추가하고 입력 오류를 해당 칸에 표시한 뒤 저장과 이력을 확인한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page, { includeSecondLessonChapter: true });
  const mock = await installObjectives(page);
  const panel = await openObjectives(page);
  await expect(panel).toContainText("아직 평가지표가 없어요.");
  await expect(panel.getByRole("button", { name: "평가지표 저장", exact: true })).toBeDisabled();

  await panel.getByRole("button", { name: "지표 추가" }).click();
  const row = panel.getByRole("region", { name: "지표 1", exact: true });
  await expect(row.getByLabel("제목")).toBeFocused();
  await expect(row.getByLabel("단계 수")).toHaveValue("4");
  await expect(row.getByLabel("1단계 이름")).toHaveValue("시작");
  await expect(page.getByRole("button", { name: "평가지표 · 저장하지 않음" })).toBeVisible();

  await panel.getByRole("button", { name: "평가지표 저장", exact: true }).click();
  await expect(row.getByLabel("제목")).toHaveAttribute("aria-invalid", "true");
  await expect(row.getByLabel("제목")).toHaveAccessibleDescription("평가지표 제목을 입력해 주세요.");
  await expect(row.getByLabel("제목")).toBeFocused();
  expect(mock.saves).toHaveLength(0);

  await row.getByLabel("제목").fill("반복문으로 같은 동작을 줄인다");
  await row.getByLabel("단계 수").selectOption("3");
  await expect(row.getByLabel("4단계 이름")).toHaveCount(0);
  await row.getByLabel("3단계 기준").fill("중첩 반복을 설계한다.");
  await expect(row.getByRole("checkbox")).toHaveCount(0);
  await panel.getByRole("button", { name: "평가지표 저장", exact: true }).click();
  await expect(page.getByText("평가지표를 저장했습니다.")).toBeVisible();
  expect(mock.saves.at(-1)).toEqual({ version: null, items: [{
    title: "반복문으로 같은 동작을 줄인다", description: "", weight: 1, lessonIds: [],
    rubric: [{ level: 1, label: "시작", descriptor: "" }, { level: 2, label: "보통", descriptor: "" }, { level: 3, label: "능숙", descriptor: "중첩 반복을 설계한다." }],
  }] });
  await expect(page.getByRole("button", { name: "평가지표", exact: true })).toBeVisible();
  await expect(panel.getByRole("button", { name: "평가지표 저장", exact: true })).toBeDisabled();

  await page.reload();
  await expect(row.getByLabel("제목")).toHaveValue("반복문으로 같은 동작을 줄인다");
  await expect(row.getByRole("checkbox")).toHaveCount(0);
  await panel.getByRole("button", { name: "평가지표 저장 이력" }).click();
  const history = page.getByRole("dialog", { name: "평가지표 저장 이력" });
  await expect(history.getByRole("list", { name: "저장 시점" })).toContainText("교안 담당 · 지표 1개");
  await expect(history).toContainText("중첩 반복을 설계한다.");
  await expect(history).not.toContainText("관련 챕터");
});

test("저장 충돌이면 작성 내용을 유지하고 최신 내용과 비교한 뒤 다시 저장한다", async ({ page }) => {
  const mock = await installObjectives(page);
  mock.saveAsOther([{ title: "처음 지표", rubric: [{ level: 1, label: "시작" }, { level: 2, label: "도달" }] }]);
  const panel = await openObjectives(page);
  const row = panel.getByRole("region", { name: "지표 1", exact: true });
  await expect(row.getByLabel("제목")).toHaveValue("처음 지표");
  await row.getByLabel("제목").fill("내가 고친 지표");
  mock.saveAsOther([{ objectiveKey: "obj-1", title: "다른 사람이 고친 지표", lessonIds: [201], rubric: [{ level: 1, label: "시작" }, { level: 2, label: "도달" }] }]);

  await panel.getByRole("button", { name: "평가지표 저장", exact: true }).click();
  const alert = panel.getByRole("alert");
  await expect(alert).toContainText("다른 변경이 먼저 저장됐어요.");
  await expect(alert).toContainText("작성한 내용은 이 화면에 남아 있어요.");
  await expect(row.getByLabel("제목")).toHaveValue("내가 고친 지표");
  await expect(panel.getByRole("button", { name: "평가지표 저장", exact: true })).toBeDisabled();
  await alert.getByRole("button", { name: "최신 내용 보기" }).click();
  const latest = page.getByRole("dialog", { name: "먼저 저장된 평가지표" });
  await expect(latest).toContainText("다른 사람이 고친 지표");
  await latest.getByRole("button", { name: "닫기" }).click();
  await alert.getByRole("button", { name: "내 내용으로 저장" }).click();
  await expect(page.getByText("평가지표를 저장했습니다.")).toBeVisible();
  expect(mock.saves.at(-1)).toMatchObject({ version: 2, items: [{ objectiveKey: "obj-1", title: "내가 고친 지표", lessonIds: [201] }] });
  await expect(panel.getByRole("alert")).toHaveCount(0);
});

test("저장하지 않은 평가지표가 있으면 탭 이동 전에 확인하고 저장한 지표 삭제도 확인한다", async ({ page }) => {
  const mock = await installObjectives(page);
  mock.saveAsOther([{ title: "처음 지표", rubric: [{ level: 1, label: "시작" }, { level: 2, label: "도달" }] }]);
  const panel = await openObjectives(page);
  const row = panel.getByRole("region", { name: "지표 1", exact: true });
  await row.getByRole("button", { name: "처음 지표 삭제" }).click();
  const confirm = page.getByRole("dialog", { name: "평가지표를 삭제할까요?" });
  await expect(confirm).toContainText("같은 지표를 되살릴 수 없고");
  await confirm.getByRole("button", { name: "삭제", exact: true }).click();
  await expect(panel).toContainText("저장하면 모든 평가지표가 삭제돼요.");
  await page.getByRole("button", { name: "목차", exact: true }).click();
  const guard = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
  await guard.getByRole("button", { name: "계속 작성" }).click();
  await expect(page).toHaveURL(/tab=objectives/);
  await panel.getByRole("button", { name: "변경 취소" }).click();
  await expect(row.getByLabel("제목")).toHaveValue("처음 지표");
  await page.getByRole("button", { name: "목차", exact: true }).click();
  await expect(guard).toHaveCount(0);
  await expect(page).toHaveURL(/tab=contents/);
});

for (const width of [390, 768, 1280]) test(`평가지표 탭은 ${width}px에서 넘치지 않고 조작 높이를 지킨다`, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 720 });
  const mock = await installObjectives(page);
  mock.saveAsOther([{ title: "반복문으로 같은 동작을 줄인다", description: "for와 while을 상황에 맞게 고른다.", lessonIds: [201],
    rubric: ["시작", "보통", "능숙", "탁월"].map((label, i) => ({ level: i + 1, label, descriptor: "예제를 따라 반복문을 쓴다." })) }]);
  const panel = await openObjectives(page);
  const row = panel.getByRole("region", { name: "지표 1", exact: true });
  await expect(row.getByLabel("제목")).toHaveValue("반복문으로 같은 동작을 줄인다");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const tabs = page.getByRole("navigation", { name: "교안 화면" }).getByRole("button");
  const tabBoxes = await Promise.all((await tabs.all()).map(tab => tab.boundingBox()));
  expect(new Set(tabBoxes.map(box => Math.round(box!.y))).size).toBe(1);
  expect(Math.max(...tabBoxes.map(box => box!.x + box!.width))).toBeLessThanOrEqual(width);
  const minimum = width < 900 ? 44 : 40;
  const name = await row.getByLabel("1단계 이름").boundingBox();
  const level = await row.getByText("1", { exact: true }).boundingBox();
  expect(name!.height).toBeGreaterThanOrEqual(minimum - 0.5);
  expect(Math.abs(level!.y - name!.y)).toBeLessThanOrEqual(1);
  const save = await panel.getByRole("button", { name: "평가지표 저장", exact: true }).boundingBox();
  const cancel = await panel.getByRole("button", { name: "변경 취소" }).boundingBox();
  expect(save!.height).toBeGreaterThanOrEqual(minimum - 0.5);
  expect(Math.abs(save!.y - cancel!.y)).toBeLessThanOrEqual(1);
  await expect(row.getByRole("checkbox")).toHaveCount(0);
  await row.getByLabel("4단계 기준").fill("반복 횟수를 직접 정한다.");
  await page.keyboard.press("Tab");
  await expect(panel.getByRole("button", { name: "지표 추가" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(panel.getByRole("button", { name: "변경 취소" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(panel.getByRole("button", { name: "평가지표 저장", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("평가지표를 저장했습니다.")).toBeVisible();
  expect(mock.saves.at(-1)).toMatchObject({ items: [{ lessonIds: [201] }] });
});

test("충돌 직후 최신 내용 조회가 실패해도 초안을 지우지 않고 다시 불러온 뒤 확인을 받아야 바꾼다", async ({ page }) => {
  const mock = await installObjectives(page);
  mock.saveAsOther([{ title: "처음 지표", rubric: [{ level: 1, label: "시작" }, { level: 2, label: "도달" }] }]);
  const panel = await openObjectives(page);
  const row = panel.getByRole("region", { name: "지표 1", exact: true });
  await row.getByLabel("제목").fill("내가 고친 지표");
  mock.saveAsOther([{ objectiveKey: "obj-1", title: "다른 사람이 고친 지표", rubric: [{ level: 1, label: "시작" }, { level: 2, label: "도달" }] }]);
  let failGet = true;
  await page.route(/\/v1\/lesson-collections\/601\/objectives$/, route => route.request().method() === "GET" && failGet
    ? route.fulfill({ status: 500, json: { status: 500, code: "INTERNAL" } }) : route.fallback());
  await panel.getByRole("button", { name: "평가지표 저장", exact: true }).click();
  const alert = panel.getByRole("alert");
  await expect(alert).toContainText("다른 변경이 먼저 저장됐어요.");
  await expect(alert.getByRole("button", { name: "최신 내용 보기" })).toHaveCount(0);
  const refetchFailed = page.waitForResponse(response => /\/lesson-collections\/601\/objectives$/.test(response.url()) && response.request().method() === "GET" && response.status() === 500);
  await alert.getByRole("button", { name: "최신 내용 다시 불러오기" }).click();
  await refetchFailed;
  await expect(alert.getByRole("button", { name: "최신 내용 다시 불러오기" })).toBeEnabled();
  await expect(row.getByLabel("제목")).toHaveValue("내가 고친 지표");
  failGet = false;
  await alert.getByRole("button", { name: "최신 내용 다시 불러오기" }).click();
  await expect(alert.getByRole("button", { name: "최신 내용 보기" })).toBeVisible();
  await expect(row.getByLabel("제목")).toHaveValue("내가 고친 지표");
  await alert.getByRole("button", { name: "최신 내용으로 바꾸기" }).click();
  const confirm = page.getByRole("dialog", { name: "최신 내용으로 바꿀까요?" });
  await confirm.getByRole("button", { name: "취소" }).click();
  await expect(row.getByLabel("제목")).toHaveValue("내가 고친 지표");
  await alert.getByRole("button", { name: "최신 내용으로 바꾸기" }).click();
  await confirm.getByRole("button", { name: "최신 내용으로 바꾸기" }).click();
  await expect(row.getByLabel("제목")).toHaveValue("다른 사람이 고친 지표");
});

test("기존 챕터 연결이 거절되면 지표 제목으로 이동해 오류를 알린다", async ({ page }) => {
  const mock = await installObjectives(page);
  mock.saveAsOther([{ title: "반복문", lessonIds: [201], rubric: [{ level: 1, label: "시작" }, { level: 2, label: "도달" }] }]);
  const panel = await openObjectives(page);
  await page.route(/\/v1\/lesson-collections\/601\/objectives$/, route => route.request().method() === "PUT"
    ? route.fulfill({ status: 422, json: { status: 422, code: "OBJECTIVE_LESSON_NOT_IN_COLLECTION", fieldErrors: { "items[0].lessonIds": "연결 오류" } } }) : route.fallback());
  await panel.getByLabel("제목").fill("반복문 활용");
  await panel.getByRole("button", { name: "평가지표 저장", exact: true }).click();
  const heading = panel.getByRole("heading", { name: "지표 1", exact: true });
  await expect(heading).toBeFocused();
  await expect(heading).toHaveAccessibleDescription("지표에 연결된 챕터가 교안에 없어요. 관리자에게 문의해 주세요.");
});

test("서버의 단계 기준 오류는 해당 기준 칸에 연결한다", async ({ page }) => {
  await installObjectives(page);
  const panel = await openObjectives(page);
  await page.route(/\/v1\/lesson-collections\/601\/objectives$/, route => route.request().method() === "PUT"
    ? route.fulfill({ status: 400, json: { status: 400, code: "VALIDATION_FAILED", message: "", fieldErrors: { "items[0].rubric[1].descriptor": "500자 이하" } } }) : route.fallback());
  await panel.getByRole("button", { name: "지표 추가" }).click();
  const row = panel.getByRole("region", { name: "지표 1", exact: true });
  await row.getByLabel("제목").fill("반복문");
  await row.getByLabel("2단계 기준").fill("너무 긴 기준");
  await panel.getByRole("button", { name: "평가지표 저장", exact: true }).click();
  await expect(row.getByLabel("2단계 기준")).toHaveAttribute("aria-invalid", "true");
  await expect(row.getByLabel("2단계 기준")).toHaveAccessibleDescription("평가지표 입력 내용을 확인해 주세요.");
  await expect(row.getByLabel("2단계 기준")).toBeFocused();
  await expect(row.getByLabel("2단계 이름")).not.toHaveAttribute("aria-invalid", "true");
});

test("교안 편집 권한이 없는 강사는 강의 홈에서 평가지표와 이력을 읽기만 한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: [], courseLessonLinks: [{ collectionId: 601, studentDefault: false }] });
  const mock = await installObjectives(page);
  mock.saveAsOther([{ title: "반복문으로 같은 동작을 줄인다", lessonIds: [201], rubric: [{ level: 1, label: "시작", descriptor: "예제를 따라 쓴다." }, { level: 2, label: "도달" }] }]);
  const requests: string[] = [];
  page.on("request", request => { if (/\/objectives/.test(request.url())) requests.push(request.method()); });
  await page.goto("/lessons?collection=601"); await loginAs(page, "Young 강사");
  await page.getByRole("button", { name: "평가지표 보기" }).click();
  await expect(page).toHaveURL(/tab=objectives/);
  const panel = page.getByRole("region", { name: "평가지표", exact: true });
  await expect(panel).toContainText("평가지표는 교안 편집 권한이 있어야 바꿀 수 있어요.");
  const list = panel.getByRole("list", { name: "평가지표 목록" });
  await expect(list).toContainText("반복문으로 같은 동작을 줄인다");
  await expect(list).toContainText("관련 챕터 · 객체지향: class와 object");
  await expect(panel.getByRole("textbox")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "평가지표 저장", exact: true })).toHaveCount(0);
  await panel.getByRole("button", { name: "평가지표 저장 이력" }).click();
  await expect(page.getByRole("dialog", { name: "평가지표 저장 이력" })).toContainText("예제를 따라 쓴다.");
  await page.getByRole("dialog", { name: "평가지표 저장 이력" }).getByRole("button", { name: "닫기" }).click();
  await page.getByRole("button", { name: "강의 홈으로" }).click();
  await expect(page.getByRole("button", { name: "평가지표 보기" })).toBeVisible();
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.filter(method => method !== "GET")).toEqual([]);
  expect(mock.saves).toHaveLength(0);
});

test("지표가 여러 개일 때 저장 충돌 알림이 화면 안에 보이고 초점을 받는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const mock = await installObjectives(page);
  const rubric = [1, 2, 3, 4].map(level => ({ level, label: `단계 ${level}`, descriptor: "기준 설명" }));
  mock.saveAsOther([1, 2, 3].map(n => ({ title: `지표 제목 ${n}`, description: "설명", lessonIds: [201], rubric })));
  const panel = await openObjectives(page);
  await panel.getByRole("region", { name: "지표 1", exact: true }).getByPlaceholder("예: 반복문으로 같은 동작을 줄인다").fill("내가 고친 지표");
  mock.saveAsOther([{ objectiveKey: "obj-1", title: "다른 사람이 고친 지표", rubric }]);
  await panel.getByRole("button", { name: "평가지표 저장", exact: true }).click();
  const alert = panel.getByRole("alert");
  await expect(alert).toBeFocused();
  const box = await alert.boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  const save = await panel.getByRole("button", { name: "평가지표 저장", exact: true }).boundingBox();
  expect(save!.y + save!.height).toBeLessThanOrEqual(844);
});

test("입력한 단계를 줄이면 확인하고 다시 늘리면 되살리며 기본 문구는 새 척도로 바꾼다", async ({ page }) => {
  await installObjectives(page);
  const panel = await openObjectives(page);
  await panel.getByRole("button", { name: "지표 추가" }).click();
  const row = panel.getByRole("region", { name: "지표 1", exact: true });
  await row.getByLabel("단계 수").selectOption("2");
  await expect(page.getByRole("dialog", { name: "단계 수를 줄일까요?" })).toHaveCount(0);
  await expect(row.getByLabel("1단계 이름")).toHaveValue("도달 전");
  await expect(row.getByLabel("2단계 이름")).toHaveValue("도달");
  await row.getByLabel("단계 수").selectOption("4");
  await expect(row.getByLabel("4단계 이름")).toHaveValue("탁월");
  await row.getByLabel("3단계 기준").fill("중첩 반복을 설계한다.");
  await row.getByLabel("4단계 이름").fill("최고");
  await row.getByLabel("단계 수").selectOption("2");
  const confirm = page.getByRole("dialog", { name: "단계 수를 줄일까요?" });
  await expect(confirm).toContainText("3·4단계에 적은 내용이 목록에서 빠져요.");
  await confirm.getByRole("button", { name: "취소" }).click();
  await expect(row.getByLabel("단계 수")).toHaveValue("4");
  await expect(row.getByLabel("4단계 이름")).toHaveValue("최고");
  await row.getByLabel("단계 수").selectOption("2");
  await confirm.getByRole("button", { name: "단계 줄이기" }).click();
  await expect(row.getByLabel("3단계 이름")).toHaveCount(0);
  await row.getByLabel("단계 수").selectOption("5");
  await expect(row.getByLabel("3단계 기준")).toHaveValue("중첩 반복을 설계한다.");
  await expect(row.getByLabel("4단계 이름")).toHaveValue("최고");
  await expect(row.getByLabel("1단계 이름")).toHaveValue("시작");
  await expect(row.getByLabel("5단계 이름")).toHaveValue("탁월");
});

test("재조회 중 변경을 취소하면 늦게 도착한 최신 내용이 충돌 안내와 덮어쓰기를 되살리지 않는다", async ({ page }) => {
  const mock = await installObjectives(page);
  const rubric = [{ level: 1, label: "시작" }, { level: 2, label: "도달" }];
  mock.saveAsOther([{ title: "처음 지표", rubric }]);
  const panel = await openObjectives(page);
  const row = panel.getByRole("region", { name: "지표 1", exact: true });
  await row.getByLabel("제목").fill("내가 고친 지표");
  mock.saveAsOther([{ objectiveKey: "obj-1", title: "다른 사람이 고친 지표", rubric }]);
  let mode: "fail" | "hold" | "pass" = "fail";
  let release: () => void = () => undefined;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route(/\/v1\/lesson-collections\/601\/objectives$/, async route => {
    if (route.request().method() !== "GET" || mode === "pass") return route.fallback();
    if (mode === "fail") return route.fulfill({ status: 500, json: { status: 500, code: "INTERNAL" } });
    await held; return route.fallback();
  });
  await panel.getByRole("button", { name: "평가지표 저장", exact: true }).click();
  const alert = panel.getByRole("alert");
  await expect(alert.getByRole("button", { name: "최신 내용 다시 불러오기" })).toBeVisible();
  mode = "hold";
  const arrived = page.waitForResponse(response => /\/lesson-collections\/601\/objectives$/.test(response.url()) && response.request().method() === "GET" && response.status() === 200);
  await alert.getByRole("button", { name: "최신 내용 다시 불러오기" }).click();
  await panel.getByRole("button", { name: "변경 취소" }).click();
  await expect(row.getByLabel("제목")).toHaveValue("처음 지표");
  await expect(panel.getByRole("alert")).toHaveCount(0);
  release(); await arrived;
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(panel.getByRole("alert")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "내 내용으로 저장" })).toHaveCount(0);
  expect(mock.saves).toHaveLength(1);
});

test("충돌 뒤 내 내용으로 저장이 지운 지표 때문에 실패하면 해당 지표로 초점을 옮기고 저장 바에 지표를 알린다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const mock = await installObjectives(page);
  const rubric = [1, 2, 3, 4].map(level => ({ level, label: `단계 ${level}`, descriptor: "기준 설명" }));
  mock.saveAsOther(["A", "B", "C"].map(name => ({ title: `지표 ${name}`, description: "설명", lessonIds: [201], rubric })));
  const panel = await openObjectives(page);
  await panel.getByRole("region", { name: "지표 1", exact: true }).getByPlaceholder("예: 반복문으로 같은 동작을 줄인다").fill("내가 고친 지표 A");
  mock.saveAsOther([{ objectiveKey: "obj-1", title: "지표 A", rubric }]);
  await panel.getByRole("button", { name: "평가지표 저장", exact: true }).click();
  await panel.getByRole("alert").getByRole("button", { name: "내 내용으로 저장" }).click();
  const alert = panel.getByRole("alert").filter({ hasText: "작성한 내용은 이 화면에 남아 있어요." });
  await expect(alert).toContainText("지표 2 · 삭제한 평가지표예요. 새 지표로 추가해 주세요.");
  const heading = panel.getByRole("heading", { name: "지표 2", exact: true });
  await expect(heading).toBeFocused();
  await expect(heading).toHaveAccessibleDescription("삭제한 평가지표예요. 새 지표로 추가해 주세요.");
  const message = panel.getByRole("region", { name: "지표 2", exact: true }).getByText("삭제한 평가지표예요. 새 지표로 추가해 주세요.");
  const box = await message.boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  expect(mock.saves.at(-1)).toMatchObject({ version: 2 });
});
