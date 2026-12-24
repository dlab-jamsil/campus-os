import type { Page } from "@playwright/test";
import { installClassGoalPlanMock } from "../api/fixtures/class-goal-plans";
import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";

const goalUrl = "/schedule?goals=46007&semester=101";

/** 앱 안에서 주소만 바꾼다. 새로고침 없이 직접 주소 진입과 같은 경로를 확인한다. */
async function visit(page: Page, url: string) {
  await page.evaluate(next => { history.pushState(null, "", next); dispatchEvent(new PopStateEvent("popstate")); }, url);
}

async function openFromSchedule(page: Page) {
  await page.getByRole("link", { name: "시간표", exact: true }).click();
  await page.getByRole("button").filter({ hasText: "토요 파이썬" }).first().click();
  await page.getByRole("complementary", { name: "학기 수업 패널" }).getByRole("link", { name: "학기 학습 목표" }).click();
  await expect(page).toHaveURL(/\/schedule\?goals=46007&semester=101$/);
  await expect(page.getByRole("heading", { name: "토요 파이썬 학기 학습 목표" })).toBeVisible();
}

test("담당 강사가 수업 상세에서 목표를 고르고 직접 추가해 확정하고, 고친 뒤 다음 차수로 다시 확정한다", async ({ page }) => {
  const mock = await installClassGoalPlanMock(page);
  await page.goto("/");
  await loginAs(page, "Young 강사");
  await openFromSchedule(page);

  await expect(page.getByText("확정 전", { exact: true })).toBeVisible();
  await expect(page.getByText("교안 지표 준비 중이에요. 필요한 목표는 직접 추가해 주세요.")).toBeVisible();
  await expect(page.getByRole("button", { name: "1차로 확정" })).toBeDisabled();

  await page.getByRole("button", { name: "반복문으로 같은 동작을 줄인다 추가", exact: true }).click();
  await expect(page.getByRole("button", { name: "반복문으로 같은 동작을 줄인다 추가됨" })).toBeDisabled();
  await page.getByRole("button", { name: "직접 추가", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "목표 직접 추가" });
  await dialog.getByRole("button", { name: "목표에 넣기" }).click();
  await expect(dialog.getByText("목표 제목을 입력해 주세요.")).toBeVisible();
  await dialog.getByLabel("목표").fill("친구 앞에서 작품을 소개한다");
  await dialog.getByLabel("단계 수").selectOption("3");
  await dialog.getByRole("button", { name: "목표에 넣기" }).click();
  await page.getByRole("textbox", { name: "수업 소개" }).fill("반복과 조건을 배워 작은 게임을 만듭니다.");
  await expect(page.getByText("저장하지 않은 변경이 있어요. 저장한 뒤 확정할 수 있어요.")).toBeVisible();

  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "학습 목표를 저장했어요." })).toBeVisible();
  expect(mock.requests.find(request => request.method === "PUT")?.body).toMatchObject({
    version: null, goals: [{ source: { setId: 9001, objectiveKey: "obj-1" } }, { title: "친구 앞에서 작품을 소개한다", rubric: [{ label: "시작" }, { label: "보통" }, { label: "능숙" }] }],
  });

  await page.getByRole("button", { name: "1차로 확정" }).click();
  const confirm = page.getByRole("dialog", { name: "토요 파이썬 학습 목표를 확정할까요?" });
  await expect(confirm).toContainText("목표 2개");
  await confirm.getByRole("button", { name: "1차로 확정" }).click();
  await expect(page.getByText("확정됨", { exact: true })).toBeVisible();
  await expect(page.getByText(/^1차 확정 · /)).toBeVisible();
  await expect(page.getByText("확정 이력 1건")).toBeVisible();
  await expect(page.getByRole("button", { name: /차로 확정/ })).toHaveCount(0);

  await page.getByRole("button", { name: "친구 앞에서 작품을 소개한다 위로 옮기기" }).click();
  await expect(page.getByText("수정 중", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("마지막 확정은 1차예요. 저장한 뒤 다시 확정하면 2차가 돼요.")).toBeVisible();
  await page.getByRole("button", { name: "2차로 확정" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "2차로 확정" }).click();
  await expect(page.getByText(/^2차 확정 · /)).toBeVisible();
  await expect(page.getByText("확정 이력 2건")).toBeVisible();

  await expect(page.getByRole("button", { name: "저장", exact: true })).toHaveCount(0);

  // 교안 지표가 개정되면 다시 열 때 행에 알리고, 저장하면 최신 문구로 복사해 초안이 된다.
  mock.reviseBasics();
  await page.getByRole("button", { name: "시간표로 돌아가기" }).click();
  await expect(page).toHaveURL(/\/schedule$/);
  await expect(page.getByRole("tab", { name: "요일 시간표" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "토요 파이썬 학기 학습 목표" })).toBeVisible();
  await expect(page.getByText("확정됨", { exact: true })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "반복문으로 같은 동작을 줄인다" }).first()).toContainText("지표가 바뀌었어요. 저장하면 최신 문구로 바뀌어요.");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("반복문으로 같은 동작을 줄인다 (개정)", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("수정 중", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "3차로 확정" })).toBeEnabled();
});

test("관리자는 주소로 바로 열고, 도달 기준·저장 충돌을 목표 행과 입력 보존으로 안내한다", async ({ page }) => {
  const mock = await installClassGoalPlanMock(page, { passLevel: 3 });
  await page.goto(goalUrl);
  await loginAs(page, "관리자");
  await expect(page.getByRole("heading", { name: /학기 학습 목표$/ })).toBeVisible();

  await page.getByRole("button", { name: "조건문으로 상황을 나눈다 추가", exact: true }).click();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await page.getByRole("button", { name: "1차로 확정" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "1차로 확정" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "조건문으로 상황을 나눈다" }).getByRole("alert"))
    .toContainText("리포트 양식의 도달 기준보다 채점 단계가 적은 목표가 있어요.");

  mock.bumpVersion();
  await page.getByRole("textbox", { name: "수업 소개" }).fill("충돌 전에 쓴 소개");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "다른 변경이 먼저 저장됐어요." })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "수업 소개" })).toHaveValue("충돌 전에 쓴 소개");
  await page.getByRole("button", { name: "최신 내용 불러오기" }).click();
  await page.getByRole("dialog", { name: "작성 중인 내용이 있어요" }).getByRole("button", { name: "최신 내용 불러오기" }).click();
  await expect(page.getByRole("textbox", { name: "수업 소개" })).toHaveValue("");
});

test("담당 밖 수업·직원·불러오기 실패·지표 없는 과정 상태를 구분한다", async ({ page }) => {
  await installClassGoalPlanMock(page, { failLoadOnce: true, emptyCandidates: true });
  await page.goto(goalUrl);
  await loginAs(page, "Young 강사");
  await expect(page.getByRole("alert")).toContainText("학기 학습 목표를 불러오지 못했어요.");
  await page.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(page.getByText("교안 지표 준비 중이에요. 필요한 목표는 직접 추가해 주세요.")).toHaveCount(2);
  await expect(page.getByText("아직 고른 목표가 없어요. 목표 후보에서 고르거나 직접 추가해 주세요.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "과정 지표" })).toHaveCount(0);

  await visit(page, "/schedule?goals=46008&semester=101");
  await expect(page.getByText("이 수업의 학습 목표를 열 수 없어요.")).toBeVisible();
  await page.getByRole("button", { name: "시간표로 돌아가기" }).last().click();
  await expect(page).toHaveURL(/\/schedule$/);

  // 전체 시간표의 다른 강사 수업에는 진입점이 없다.
  await page.getByRole("button", { name: "전체 시간표", exact: true }).click();
  await page.getByRole("button").filter({ hasText: "스크래치 프로젝트" }).first().click();
  await expect(page.getByText("Scratch P1").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "학기 학습 목표" })).toHaveCount(0);
});

test("직원은 학기 학습 목표 주소에서 시간표로 돌아가고 목표 API를 부르지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: ["SCHEDULE_EDIT"] });
  const mock = await installClassGoalPlanMock(page);
  await page.goto(goalUrl);
  await loginWithCredentials(page, "staff");
  await expect(page).not.toHaveURL(/goals=/);
  await expect(page.getByRole("heading", { name: /학기 학습 목표$/ })).toHaveCount(0);
  expect(mock.requests).toHaveLength(0);
});

for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1280, height: 720 }]) {
  test(`${viewport.width}px에서 목표 화면이 가로로 넘치지 않고 열이 맞춰진다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await installClassGoalPlanMock(page);
    await page.goto(goalUrl);
    await loginAs(page, "Young 강사");
    await page.getByRole("button", { name: "반복문으로 같은 동작을 줄인다 추가", exact: true }).click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const selected = await page.getByRole("heading", { name: "수업 소개" }).boundingBox();
    const candidates = await page.getByRole("heading", { name: "목표 후보" }).boundingBox();
    expect(selected && candidates).toBeTruthy();
    if (viewport.width >= 1024) expect(Math.abs(selected!.y - candidates!.y)).toBeLessThanOrEqual(12);
    else expect(candidates!.y).toBeGreaterThan(selected!.y);
    for (const name of ["저장", "1차로 확정"]) {
      const box = await page.getByRole("button", { name, exact: true }).boundingBox();
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
      expect(box!.height).toBeGreaterThanOrEqual(viewport.width < 900 ? 44 : 36);
    }
  });
}
