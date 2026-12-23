import type { Locator, Page, TestInfo } from "@playwright/test";
import { openPaper } from "./support/lesson-authoring";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

/** 공용 PageTabs 계약: 한 줄 정렬, 터치 44px·데스크톱 40px, 방향키·Home·End 이동과 roving tabindex. */
async function expectPageTabs(page: Page, list: Locator, count: number, width: number, info: TestInfo, shot: string) {
  const tabs = list.getByRole("tab");
  await expect(tabs).toHaveCount(count, { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: info.outputPath(`195-${shot}-${width}.png`), animations: "disabled" });
  const row = (await list.boundingBox())!;
  for (const tab of await tabs.all()) {
    const box = (await tab.boundingBox())!;
    expect(box.y).toBe(row.y);
    expect(box.height).toBe(width <= 900 ? 44 : 40);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await list.getByRole("tab", { selected: true }).focus();
  const last = count - 1;
  for (const [key, index] of [["Home", 0], ["End", last], ["ArrowRight", 0], ["ArrowLeft", last], ["Home", 0], ["ArrowRight", 1]] as const) {
    await page.keyboard.press(key);
    const tab = tabs.nth(index);
    await expect(tab).toBeFocused();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(list.locator('[tabindex="0"]')).toHaveCount(1);
    await expect(page.locator("#" + await tab.getAttribute("aria-controls"))).toBeVisible();
  }
}

for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]] as const) {
  test.describe(`${width}px 남은 페이지 탭`, () => {
    test.use({ viewport: { width, height } });

    test("출결과 과정 관리 탭은 공용 밑줄 탭을 쓴다", async ({ page }, info) => {
      await page.goto("/attendance?date=2026-08-25");
      await loginAs(page, "관리자");
      const attendance = page.getByRole("tablist", { name: "출결 메뉴" });
      await expect(attendance.getByRole("tab", { name: /^보강 관리, 일정 필요 \d+건$/ })).toBeVisible({ timeout: 15_000 });
      await expectPageTabs(page, attendance, 2, width, info, "attendance");
      await expect(page).toHaveURL(/view=makeup/);

      await page.goto("/curriculum?view=catalog");
      await expectPageTabs(page, page.getByRole("tablist", { name: "과정 관리 메뉴" }), 2, width, info, "curriculum");
      await expect(page.getByRole("tabpanel", { name: "로드맵 편집" })).toBeVisible();
    });

    test("강사 홈 내 업무 탭과 수업 관리 창 탭은 공용 밑줄 탭을 쓴다", async ({ page }, info) => {
      await page.goto("/");
      await loginAs(page, "Young 강사");
      const tasks = page.getByRole("tablist", { name: "내 업무" });
      await tasks.scrollIntoViewIfNeeded();
      await expectPageTabs(page, tasks, 2, width, info, "teacher-home");
      await expect(page.getByRole("tabpanel", { name: /담당 학생 피드백/ })).toBeVisible();

      await page.getByRole("button", { name: "수업 관리", exact: true }).first().click();
      const dialog = page.getByRole("dialog", { name: /수업 관리$/ });
      await expectPageTabs(page, dialog.getByRole("tablist", { name: "수업 관리 메뉴" }), 2, width, info, "class-journal");
      await expect(dialog.getByRole("tabpanel", { name: "학생 메모" })).toBeVisible();
    });

    test("교안 편집 방식 탭은 공용 밑줄 탭을 쓰고 접근성 이름을 유지한다", async ({ page }, info) => {
      await page.unroute("**/api/v1/**"); await installAuthMock(page);
      await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
      await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
      await openPaper(page);
      const modes = page.getByRole("tablist", { name: "교안 편집 방식" });
      await expect(modes.getByRole("tab")).toHaveText(["문서", "일반", "MD"]);
      for (const name of ["문서 편집", "일반 편집", "Markdown 편집"]) await expect(modes.getByRole("tab", { name, exact: true })).toBeVisible();
      await expectPageTabs(page, modes, 3, width, info, "lesson-editor");
      await expect(page.getByRole("region", { name: "교안 본문 편집", exact: true })).toBeVisible();
      const title = (await page.getByLabel("페이지 제목", { exact: true }).boundingBox())!;
      const row = (await modes.boundingBox())!;
      expect(Math.abs(row.y + row.height / 2 - (title.y + title.height / 2))).toBeLessThanOrEqual(2);
    });
  });
}

test("시간표 보기는 뒤로 가기와 새로고침에서 복원된다", async ({ page }) => {
  await page.goto("/schedule");
  await loginAs(page, "관리자");
  const views = page.getByRole("tablist", { name: "시간표 화면 방식" });
  const selected = () => views.getByRole("tab", { selected: true });
  const initial = await selected().textContent();
  await views.getByRole("tab", { name: /^월간/ }).click();
  await expect(page).toHaveURL(/view=month/);
  await page.reload();
  await expect(selected()).toHaveText(/^월간/);
  await views.getByRole("tab", { name: "오늘 수업" }).click();
  await expect(page).toHaveURL(/view=today/);
  await page.goBack();
  await expect(page).toHaveURL(/view=month/);
  await expect(selected()).toHaveText(/^월간/);
  await page.goBack();
  await expect(page).not.toHaveURL(/view=/);
  await expect(selected()).toHaveText(initial!);
});

test("문자 탭은 주소에 남아 뒤로 가기와 새로고침에서 복원되고 작성 중 내용은 그대로 둔다", async ({ page }) => {
  await page.goto("/messages");
  await loginAs(page, "관리자");
  const tabs = page.getByRole("tablist", { name: "문자 관리 보기" });
  const title = page.getByLabel("제목", { exact: true });
  await title.fill("탭을 오가도 남는 제목");
  await tabs.getByRole("tab", { name: "템플릿", exact: true }).click();
  await expect(page).toHaveURL(/tab=templates/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await tabs.getByRole("tab", { name: /문자 기록/ }).click();
  await expect(page).toHaveURL(/tab=history/);
  await page.goBack();
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText("템플릿");
  await page.goBack();
  await expect(page).not.toHaveURL(/tab=/);
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText("새 발송");
  await expect(title).toHaveValue("탭을 오가도 남는 제목");

  await title.fill("");
  await page.goto("/messages?tab=history");
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText(/문자 기록/);
  await page.reload();
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText(/문자 기록/);
});
