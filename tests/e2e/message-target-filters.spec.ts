import type { Page } from "@playwright/test";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";
import { installMessageTargetRoster } from "./support/message-targets-fixture";

async function openComposer(page: Page, count: number) {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  const roster = await installMessageTargetRoster(page, count);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await expect(page.getByRole("list", { name: "발송 대상 학생" }).getByRole("checkbox")).toHaveCount(count);
  await expect(page.getByLabel("이름 검색")).toBeVisible();
  await expect(conditionGroup(page, "학년")).toBeHidden();
  await page.locator("summary").filter({ hasText: "담당 선생님 조건" }).click();
  return { mock, ...roster };
}

const conditionGroup = (page: Page, name: string) => page.getByRole("group", { name: new RegExp(`^${name}`) });
const rows = (page: Page) => page.getByRole("list", { name: "발송 대상 학생" }).getByRole("checkbox");
const selectAll = (page: Page) => page.getByRole("checkbox", { name: "조건에 맞는 학생 모두 선택" });

async function fillMessage(page: Page) {
  await page.getByLabel("제목", { exact: true }).fill("수업 안내");
  await page.getByLabel("발송 내용", { exact: true }).fill("다음 주 수업 안내입니다.");
}

test("반·학년·담당 선생님은 같은 종류끼리 OR, 종류끼리 AND로 좁히고 결과를 학생 대상으로 보낸다", async ({ page }) => {
  const { mock, roster, queries } = await openComposer(page, 60);
  expect(queries.filter(query => query.includes("status=ACTIVE")).every(query => query.includes("size=100"))).toBe(true);
  await expect(selectAll(page)).toBeDisabled();
  await expect(page.getByText("0명 선택")).toBeVisible();

  await conditionGroup(page, "학년").getByRole("button", { name: "중1" }).click();
  await conditionGroup(page, "학년").getByRole("button", { name: "중2" }).click();
  await conditionGroup(page, "담당 선생님").getByRole("button", { name: "Young" }).click();
  await expect(conditionGroup(page, "학년").getByRole("button", { name: "중1" })).toHaveAttribute("aria-pressed", "true");
  const expected = roster.filter(student => ["중1", "중2"].includes(student.grade) && student.classIds.some(id => id === 61 || id === 63));
  expect(expected.length).toBeGreaterThan(0);
  await expect(page.getByRole("status").filter({ hasText: "조건에 맞는 학생" })).toContainText(`${expected.length}명`);
  await expect(rows(page)).toHaveCount(expected.length);
  await expect(selectAll(page)).toBeChecked();
  await expect(page.getByText(`${expected.length}명 선택`)).toBeVisible();

  // Adding a second class keeps OR inside the class kind and AND with the grade and teacher kinds.
  await conditionGroup(page, "반").getByRole("button", { name: "토요 파이썬" }).click();
  await conditionGroup(page, "반").getByRole("button", { name: "수요 스크래치" }).click();
  const narrowed = expected.filter(student => student.classIds.some(id => id === 61 || id === 62));
  await expect(rows(page)).toHaveCount(narrowed.length);

  await fillMessage(page);
  await page.getByRole("button", { name: "발송 내용 확인" }).click();
  const preview = page.getByRole("region", { name: "발송 전 확인" });
  await expect(preview).toContainText("수요 스크래치·토요 파이썬 / 중1·중2 / Young 선생님 담당");
  await expect(preview).toContainText(`${narrowed.length}명`);
  await preview.getByRole("button", { name: "발송 접수" }).click();
  await expect.poll(() => mock.getMessageMutations().length).toBe(1);
  const body = mock.getMessageMutations()[0].body as { targetType: string; recipients: { studentId: string | number }[] };
  expect(body.targetType).toBe("STUDENT");
  expect(body.recipients.map(item => Number(item.studentId)).sort()).toEqual(narrowed.map(student => student.id).sort());
});

test("조건에 맞는 학생 모두 선택은 기본이고 개별 제외·전체 해제·다시 선택을 확인 문구에 반영한다", async ({ page }) => {
  const { mock, roster } = await openComposer(page, 40);
  await conditionGroup(page, "학년").getByRole("button", { name: "초5" }).click();
  const matched = roster.filter(student => student.grade === "초5");
  await expect(selectAll(page)).toBeChecked();

  await rows(page).first().uncheck();
  await expect(page.getByRole("status").filter({ hasText: "조건에 맞는 학생" })).toContainText("1명 제외");
  await expect(selectAll(page)).not.toBeChecked();
  expect(await selectAll(page).evaluate(element => (element as HTMLInputElement).indeterminate)).toBe(true);
  await expect(page.getByText(`${matched.length - 1}명 선택`)).toBeVisible();

  await fillMessage(page);
  await page.getByRole("button", { name: "발송 내용 확인" }).click();
  const preview = page.getByRole("region", { name: "발송 전 확인" });
  await expect(preview).toContainText("초5 / 1명 제외");
  await expect(preview.getByRole("definition").nth(1)).toHaveText(`${matched.length - 1}명`);
  await expect(preview.getByRole("definition").last()).toHaveText(`대표 보호자 ${matched.length - 1}명`);

  await selectAll(page).check();
  await expect(page.getByText(`${matched.length}명 선택`)).toBeVisible();
  await selectAll(page).uncheck();
  await expect(page.getByText("0명 선택")).toBeVisible();
  await expect(page.getByRole("button", { name: "발송 내용 확인" })).toBeDisabled();
  await rows(page).nth(1).check();
  await expect(page.getByText("1명 선택")).toBeVisible();
  await page.getByRole("button", { name: "발송 내용 확인" }).click();
  await page.getByRole("button", { name: "발송 접수", exact: true }).click();
  await expect.poll(() => mock.getMessageMutations().length).toBe(1);
  expect((mock.getMessageMutations()[0].body as { recipients: { studentId: number }[] }).recipients.map(item => Number(item.studentId))).toEqual([matched[1].id]);
});

test("이름 검색은 목록만 좁히고 선택은 유지한다", async ({ page }) => {
  const { roster } = await openComposer(page, 30);
  await conditionGroup(page, "반").getByRole("button", { name: "토요 파이썬" }).click();
  const matched = roster.filter(student => student.classIds.includes(61));
  await page.getByRole("searchbox", { name: "이름 검색" }).fill(matched[2].name);
  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByText(`검색 결과 1명 · 선택한 학생 총 ${matched.length}명`)).toBeVisible();
  await page.getByRole("button", { name: "선택한 학생만 보기" }).click();
  await expect(rows(page)).toHaveCount(matched.length);
  await page.getByRole("button", { name: "목록으로 돌아가기" }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByRole("list", { name: "발송 대상 학생" })).toContainText(matched[2].name);
  await expect(page.getByText(`${matched.length}명 선택`)).toBeVisible();
  await page.getByRole("searchbox", { name: "이름 검색" }).fill("없는이름");
  await expect(page.getByText("이름이 일치하는 학생이 없습니다.")).toBeVisible();
  await page.getByRole("searchbox", { name: "이름 검색" }).fill("");
  await expect(rows(page)).toHaveCount(matched.length);
});

test("전체 원생은 목록 체크 없이 기존 전체 대상으로 보내고 확인에 대상 수를 보인다", async ({ page }) => {
  const { mock } = await openComposer(page, 25);
  await page.getByLabel("대상 조건").selectOption("ALL");
  await expect(page.getByRole("list", { name: "발송 대상 학생" })).toHaveCount(0);
  await expect(page.getByText("재원생 25명의 대표 보호자에게 보냅니다.", { exact: false })).toBeVisible();
  await fillMessage(page);
  await page.getByRole("button", { name: "발송 내용 확인" }).click();
  await expect(page.getByRole("region", { name: "발송 전 확인" })).toContainText("재원생 25명의 대표 보호자");
  await page.getByRole("button", { name: "발송 접수", exact: true }).click();
  await expect.poll(() => mock.getMessageMutations().length).toBe(1);
  expect(mock.getMessageMutations()[0].body).toMatchObject({ targetType: "ALL", recipients: [] });
});

test("수백 명도 한 줄 목록으로 고르고 100명 이상이면 발송 전 확인 경고를 함께 보인다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const { roster, queries } = await openComposer(page, 320);
  expect(queries.filter(query => query.includes("status=ACTIVE"))).toHaveLength(4);
  const firstRow = (await rows(page).first().locator("xpath=ancestor::label").boundingBox())!;
  expect(firstRow.height).toBeLessThanOrEqual(41);
  await conditionGroup(page, "담당 선생님").getByRole("button", { name: "Young" }).click();
  const matched = roster.filter(student => student.classIds.some(id => id === 61 || id === 63));
  expect(matched.length).toBeGreaterThanOrEqual(100);
  await expect(page.getByText(`${matched.length}명 선택`)).toBeVisible();
  await fillMessage(page);
  await page.getByRole("button", { name: "발송 내용 확인" }).click();
  const preview = page.getByRole("region", { name: "발송 전 확인" });
  await expect(preview).toContainText(`선택한 대상이 ${matched.length}명입니다`);
  await expect(preview).toContainText(`외 ${matched.length - 20}명`);
});

test("강사는 캠퍼스 문자 화면과 대상 학생 목록에 들어가지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: ["STUDENT_RECORDS"] });
  const { queries } = await installMessageTargetRoster(page, 30);
  await page.goto("/messages"); await loginAs(page, "Young 강사");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("link", { name: /^문자 발송/ })).toHaveCount(0);
  expect(queries.filter(query => query.includes("status=ACTIVE"))).toEqual([]);
});

test("선택 명단에서 키보드로 제외하면 다음 학생과 목록 복귀 버튼으로 초점이 이어진다", async ({ page }) => {
  await openComposer(page, 30);
  await rows(page).first().check();
  await rows(page).nth(1).check();
  await page.getByRole("button", { name: "선택한 학생만 보기" }).click();
  await rows(page).first().press("Space");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "목록으로 돌아가기" })).toBeFocused();
});
