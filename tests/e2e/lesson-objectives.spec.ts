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
  // 서버가 거절한 챕터는 관련 챕터 칸에 안내합니다.
  await row.getByLabel("반복문 프로젝트").check();
  await panel.getByRole("button", { name: "평가지표 저장", exact: true }).click();
  await expect(row.getByRole("group", { name: "관련 챕터" })).toContainText("이 교안에 있는 챕터만 선택해 주세요.");
  await row.getByLabel("반복문 프로젝트").uncheck();
  await row.getByLabel("객체지향: class와 object").check();
  await panel.getByRole("button", { name: "평가지표 저장", exact: true }).click();
  await expect(page.getByText("평가지표를 저장했습니다.")).toBeVisible();
  expect(mock.saves.at(-1)).toEqual({ version: null, items: [{
    title: "반복문으로 같은 동작을 줄인다", description: "", weight: 1, lessonIds: [201],
    rubric: [{ level: 1, label: "시작", descriptor: "" }, { level: 2, label: "보통", descriptor: "" }, { level: 3, label: "능숙", descriptor: "중첩 반복을 설계한다." }],
  }] });
  await expect(page.getByRole("button", { name: "평가지표", exact: true })).toBeVisible();
  await expect(panel.getByRole("button", { name: "평가지표 저장", exact: true })).toBeDisabled();

  await page.reload();
  await expect(row.getByLabel("제목")).toHaveValue("반복문으로 같은 동작을 줄인다");
  await expect(row.getByLabel("객체지향: class와 object")).toBeChecked();
  await panel.getByRole("button", { name: "평가지표 저장 이력" }).click();
  const history = page.getByRole("dialog", { name: "평가지표 저장 이력" });
  await expect(history.getByRole("list", { name: "저장 시점" })).toContainText("교안 담당 · 지표 1개");
  await expect(history).toContainText("중첩 반복을 설계한다.");
  await expect(history).toContainText("관련 챕터 · 객체지향: class와 object");
});

test("저장 충돌이면 작성 내용을 유지하고 최신 내용과 비교한 뒤 다시 저장한다", async ({ page }) => {
  const mock = await installObjectives(page);
  mock.saveAsOther([{ title: "처음 지표", rubric: [{ level: 1, label: "시작" }, { level: 2, label: "도달" }] }]);
  const panel = await openObjectives(page);
  const row = panel.getByRole("region", { name: "지표 1", exact: true });
  await expect(row.getByLabel("제목")).toHaveValue("처음 지표");
  await row.getByLabel("제목").fill("내가 고친 지표");
  mock.saveAsOther([{ objectiveKey: "obj-1", title: "다른 사람이 고친 지표", rubric: [{ level: 1, label: "시작" }, { level: 2, label: "도달" }] }]);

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
  expect(mock.saves.at(-1)).toMatchObject({ version: 2, items: [{ objectiveKey: "obj-1", title: "내가 고친 지표" }] });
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
});
