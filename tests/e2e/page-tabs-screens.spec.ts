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
      await expect(page.getByRole("tabpanel", { name: /담당 학생 리포트/ })).toBeVisible();

      await page.getByRole("button", { name: "수업 관리", exact: true }).first().click();
      const dialog = page.getByRole("dialog", { name: /수업 관리$/ });
      await expectPageTabs(page, dialog.getByRole("tablist", { name: "수업 관리 메뉴" }), 2, width, info, "class-journal");
      await expect(dialog.getByRole("tabpanel", { name: "학생 메모" })).toBeVisible();
    });

    test("교안 편집 방식은 영역 안 모드 전환이라 세그먼트 모양을 쓰고 방향키로 바꾼다", async ({ page }, info) => {
      await page.unroute("**/api/v1/**"); await installAuthMock(page);
      await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page, "관리자");
      await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
      await openPaper(page);
      const modes = page.getByRole("tablist", { name: "교안 편집 방식" });
      const tabs = modes.getByRole("tab");
      await expect(tabs).toHaveText(["문서", "일반", "MD"]);
      for (const name of ["문서 편집", "일반 편집", "Markdown 편집"]) await expect(modes.getByRole("tab", { name, exact: true })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: info.outputPath(`195-lesson-editor-${width}.png`), animations: "disabled" });
      // 세그먼트: 배경이 있는 한 덩어리이고 밑줄이 없다. 각 버튼과 묶음 높이는 같은 줄 조작과 같은 터치 기준을 따른다.
      expect(await modes.evaluate(node => getComputedStyle(node).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
      expect(await modes.getByRole("tab", { selected: true }).evaluate(node => getComputedStyle(node).borderBottomWidth)).toBe("0px");
      for (const tab of await tabs.all()) expect((await tab.boundingBox())!.height).toBe(width <= 900 ? 44 : 40);
      const row = (await modes.boundingBox())!;
      expect(row.height).toBe(width <= 900 ? 44 : 40);
      const title = (await page.getByLabel("페이지 제목", { exact: true }).boundingBox())!;
      expect(Math.abs(row.y + row.height / 2 - (title.y + title.height / 2))).toBeLessThanOrEqual(2);
      const nextGap = await modes.evaluate(node => node.nextElementSibling!.getBoundingClientRect().left - node.getBoundingClientRect().right);
      expect(nextGap).toBeGreaterThanOrEqual(8);
      const pane = page.getByRole("group", { name: "편집 영역" });
      if (await pane.isVisible()) expect(row.y).toBeGreaterThanOrEqual((await pane.boundingBox())!.y + (await pane.boundingBox())!.height);
      await modes.getByRole("tab", { selected: true }).focus();
      for (const [key, index] of [["End", 2], ["ArrowRight", 0], ["ArrowLeft", 2], ["Home", 0], ["ArrowRight", 1]] as const) {
        await page.keyboard.press(key);
        await expect(tabs.nth(index)).toBeFocused();
        await expect(tabs.nth(index)).toHaveAttribute("aria-selected", "true");
        await expect(modes.locator('[tabindex="0"]')).toHaveCount(1);
        await expect(page.getByRole("tabpanel", { name: await tabs.nth(index).getAttribute("aria-label") ?? "" })).toBeVisible();
      }
      await expect(page.getByRole("region", { name: "교안 본문 편집", exact: true })).toBeVisible();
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

test("학생 배정 중 뒤로 가기로 다른 보기에 오면 배정을 끝내고 선택 탭을 조작할 수 있다", async ({ page }) => {
  await page.goto("/schedule?view=month");
  await loginAs(page, "관리자");
  const views = page.getByRole("tablist", { name: "시간표 화면 방식" });
  const assign = page.getByRole("button", { name: "학생 배정", exact: true });
  // 월간 달력에서 배정을 켜면 요일 시간표로 바꾸되 기록을 쌓지 않는다.
  const before = await page.evaluate(() => history.length);
  await assign.click();
  await expect(page).not.toHaveURL(/view=/);
  await expect(page.getByRole("button", { name: "학생 배정 종료" }).first()).toBeVisible();
  expect(await page.evaluate(() => history.length)).toBe(before);
  await page.getByRole("button", { name: "학생 배정 종료" }).first().click();

  await views.getByRole("tab", { name: "오늘 수업" }).click();
  await expect(page).toHaveURL(/view=today/);
  await views.getByRole("tab", { name: "요일 시간표" }).click();
  await expect(page).not.toHaveURL(/view=/);
  await assign.click();
  await expect(views.getByRole("tab", { name: "오늘 수업" })).toBeDisabled();
  await page.goBack();
  await expect(page).toHaveURL(/view=today/);
  const selected = views.getByRole("tab", { selected: true });
  await expect(selected).toHaveText("오늘 수업");
  await expect(selected).toBeEnabled();
  await expect(views.locator('[tabindex="0"]')).toHaveCount(1);
  await expect(page.getByRole("button", { name: "학생 배정 종료" })).toHaveCount(0);
  await selected.focus();
  await page.keyboard.press("End");
  await expect(views.getByRole("tab", { name: /^월간/ })).toBeFocused();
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

  // 탭 이동은 묻지 않지만 다른 화면으로 나가면 작성 중 확인창을 띄운다.
  await tabs.getByRole("tab", { name: "템플릿", exact: true }).click();
  await page.getByRole("link", { name: "학생 관리" }).first().click();
  const prompt = page.getByRole("dialog", { name: "작성 중인 내용이 있어요" });
  await expect(prompt).toBeVisible();
  await prompt.getByRole("button", { name: "계속 작성" }).click();
  await expect(page).toHaveURL(/\/messages\?tab=templates/);
  await tabs.getByRole("tab", { name: "새 발송", exact: true }).click();

  await title.fill("");
  await page.goto("/messages?tab=history");
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText(/문자 기록/);
  await page.reload();
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText(/문자 기록/);
});
