import { expect, loginAs, test, type Page } from "./support/core-flow-fixture";

const widths = [320, 360, 390, 600, 640, 768, 1024, 1101, 1120, 1280, 1440];
const heightFor = (width: number) => width < 700 ? 844 : width < 1100 ? 1024 : 720;

async function measure(page: Page, name: string) {
  const list = page.getByRole("tablist", { name });
  await expect(list).toBeVisible();
  return list.evaluate(element => {
    const row = element.getBoundingClientRect();
    const tabs = Array.from(element.querySelectorAll<HTMLElement>('[role="tab"]')).map(tab => {
      const box = tab.getBoundingClientRect();
      return { left: box.left, right: box.right, top: box.top, height: box.height, clipped: tab.scrollWidth > tab.clientWidth, selected: tab.getAttribute("aria-selected") === "true" };
    });
    const style = getComputedStyle(element);
    return {
      row: { left: row.left, right: row.right }, tabs, gaps: tabs.slice(1).map((tab, index) => tab.left - tabs[index].right),
      overflow: element.scrollWidth - element.clientWidth, scrollLeft: element.scrollLeft,
      moreStart: element.hasAttribute("data-more-start"), moreEnd: element.hasAttribute("data-more-end"), mask: style.maskImage || style.webkitMaskImage,
      pageOverflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
}

type Measure = Awaited<ReturnType<typeof measure>>;

function expectSingleLeftAlignedRow(result: Measure, count: number) {
  expect(result.tabs).toHaveLength(count);
  expect(new Set(result.tabs.map(tab => Math.round(tab.top))).size).toBe(1);
  expect(result.tabs.every(tab => !tab.clipped && tab.height >= 40)).toBe(true);
  expect(result.pageOverflow).toBeLessThanOrEqual(0);
  // 탭 사이 간격이 일정해야 한다(space-between으로 퍼지지 않음).
  expect(Math.max(...result.gaps) - Math.min(...result.gaps)).toBeLessThanOrEqual(1);
  if (result.overflow <= 1) {
    expect(Math.round(result.tabs[0].left)).toBe(Math.round(result.row.left));
    // 마지막 탭이 패널 오른쪽 끝에 붙지 않고 여백이 남는다.
    expect(result.row.right - result.tabs[count - 1].right).toBeGreaterThanOrEqual(8);
    expect(result.moreStart || result.moreEnd).toBe(false);
  } else {
    // 넘치면 끝쪽을 흐리게 해 더 있는 탭을 알리고, 활성 탭은 보이는 영역 안에 있다.
    expect(result.moreStart || result.moreEnd).toBe(true);
    expect(result.mask).toContain("gradient");
    const active = result.tabs.find(tab => tab.selected)!;
    expect(active.left).toBeGreaterThanOrEqual(result.row.left - 1);
    expect(active.right).toBeLessThanOrEqual(result.row.right + 1);
  }
}

for (const width of widths) {
  test(`${width}px 학생 상세·프로필 탭이 한 줄로 잘리지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height: heightFor(width) });
    await page.goto("/students");
    await loginAs(page, "관리자");
    await page.getByRole("row", { name: /샘플학생01/ }).first().click();
    expectSingleLeftAlignedRow(await measure(page, "학생 상세 영역"), 4);
    await page.getByRole("link", { name: "프로필", exact: true }).click();
    expectSingleLeftAlignedRow(await measure(page, "학생 프로필 탭"), 5);
  });
}

test("넘치는 탭은 가장자리를 흐리게 하고 고른 탭을 흐림 안쪽으로 스크롤한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/students?student=4&view=profile");
  await loginAs(page, "관리자");
  const list = page.getByRole("tablist", { name: "학생 프로필 탭" });
  await expect(list).toBeVisible();
  // 라벨이 길어지거나 탭이 늘어난 경우를 간격으로 흉내 낸다.
  await page.addStyleTag({ content: '[role="tablist"][aria-label="학생 프로필 탭"] { --page-tab-gap: 72px !important; }' });
  await list.getByRole("tab", { name: "기록·상담", exact: true }).click();
  await expect(list).toHaveAttribute("data-more-start", "");
  let result = await measure(page, "학생 프로필 탭");
  expect(result.overflow).toBeGreaterThan(0);
  expect(result.moreEnd).toBe(false);
  expect(result.mask).toContain("gradient");
  let active = result.tabs.find(tab => tab.selected)!;
  // 마지막 탭은 끝까지 스크롤되므로 흐림 없이 완전히 보인다.
  expect(active.right).toBeLessThanOrEqual(result.row.right + 1);
  expect(new Set(result.tabs.map(tab => Math.round(tab.top))).size).toBe(1);

  await page.keyboard.press("Home");
  await expect(list.getByRole("tab", { name: "개요", exact: true })).toBeFocused();
  await expect(list).toHaveAttribute("data-more-end", "");
  await expect(list).not.toHaveAttribute("data-more-start", "");
  result = await measure(page, "학생 프로필 탭");
  active = result.tabs.find(tab => tab.selected)!;
  expect(active.left).toBeGreaterThanOrEqual(result.row.left - 1);

  // 가운데 탭을 고르면 흐린 가장자리에 가리지 않도록 안쪽으로 스크롤한다.
  for (const name of ["포트폴리오", "출결", "피드백"]) {
    await page.keyboard.press("ArrowRight");
    await expect(list.getByRole("tab", { name, exact: true })).toBeFocused();
  }
  result = await measure(page, "학생 프로필 탭");
  active = result.tabs.find(tab => tab.selected)!;
  if (result.moreEnd) expect(active.right).toBeLessThanOrEqual(result.row.right - 24);
  if (result.moreStart) expect(active.left).toBeGreaterThanOrEqual(result.row.left + 24);

  await list.evaluate(element => element.scrollTo({ left: 60 }));
  await expect(list).toHaveAttribute("data-more-start", "");
  await expect(list).toHaveAttribute("data-more-end", "");
});

test("학생 상세·프로필 탭은 방향키·Home·End로 이동하고 패널과 연결된다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("row", { name: /샘플학생01/ }).first().click();
  const detail = page.getByRole("tablist", { name: "학생 상세 영역" });
  const first = detail.getByRole("tab", { name: "수업·기록", exact: true });
  await expect(first).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "수업·기록" })).toBeVisible();
  await first.focus();
  await page.keyboard.press("ArrowRight");
  await expect(detail.getByRole("tab", { name: "보호자 연락", exact: true })).toBeFocused();
  await expect(detail.getByRole("tab", { name: "보호자 연락", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "보호자 연락" })).toBeVisible();
  await page.keyboard.press("End");
  await expect(detail.getByRole("tab", { name: "기본정보", exact: true })).toBeFocused();
  await expect(page.getByRole("heading", { name: "학생 기본정보" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(first).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(detail.getByRole("tab", { name: "기본정보", exact: true })).toBeFocused();
  await page.keyboard.press("Home");
  await expect(first).toBeFocused();
  await expect(detail.getByRole("tab", { selected: true })).toHaveCount(1);
  const detailColor = await first.evaluate(tab => getComputedStyle(tab).color);

  await page.getByRole("link", { name: "프로필", exact: true }).click();
  const profile = page.getByRole("tablist", { name: "학생 프로필 탭" });
  const overview = profile.getByRole("tab", { name: "개요", exact: true });
  await expect(overview).toHaveAttribute("aria-selected", "true");
  await overview.focus();
  await page.keyboard.press("ArrowRight");
  await expect(profile.getByRole("tab", { name: "포트폴리오", exact: true })).toBeFocused();
  await expect(page).toHaveURL(/tab=portfolio/);
  await page.keyboard.press("End");
  await expect(profile.getByRole("tab", { name: "기록·상담", exact: true })).toBeFocused();
  await expect(page).toHaveURL(/tab=records/);
  await expect(page.getByRole("tabpanel", { name: "기록·상담" })).toBeVisible();
  // 활성 색은 공용 페이지 탭 색 하나로 맞춘다.
  expect(await profile.getByRole("tab", { selected: true }).evaluate(tab => getComputedStyle(tab).color)).toBe(detailColor);
});
