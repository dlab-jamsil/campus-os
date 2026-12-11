import { expect, loginAs, test } from "./support/core-flow-fixture";

const summary = (needsConfirmationCount: number, failedCount: number) => ({ needsConfirmationCount, failedCount, practiceMode: true, smsStub: true, alimtalkStub: true, senderNumberConfigured: false, kakaoChannelConfigured: false });

test("0건 배지는 숨기고 메뉴에는 가장 급한 건수 하나만 두되 읽는 이름에는 모든 건수를 남긴다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  let counts = summary(0, 0);
  await page.route("**/api/v1/messages/status-summary", route => route.fulfill({ json: counts }));
  await page.goto("/messages"); await loginAs(page, "관리자");
  const menu = page.getByRole("link", { name: /^문자 발송/ });
  await expect(page.getByRole("tab", { name: "문자 기록", exact: true })).toBeVisible();
  await expect(menu).toHaveAccessibleName("문자 발송");
  await expect(page.getByLabel(/0건$/)).toHaveCount(0);

  counts = summary(3, 2);
  await page.reload();
  await expect(menu).toHaveAccessibleName("문자 발송 실패 2건, 확인 필요 3건");
  await expect(menu).toContainText("실패 2");
  await expect(menu).not.toContainText("확인 3");
  const sibling = page.getByRole("link", { name: "운영기록", exact: true });
  expect(Math.round((await menu.boundingBox())!.height)).toBe(Math.round((await sibling.boundingBox())!.height));
  const tab = page.getByRole("tab", { name: /문자 기록/ });
  await expect(tab.getByLabel("확인 필요 3건")).toBeVisible();
  await expect(tab.getByLabel("실패 2건")).toBeVisible();

  counts = summary(4, 0);
  await page.reload();
  await expect(menu).toHaveAccessibleName("문자 발송 확인 필요 4건");
  await expect(menu).toContainText("확인 4");
  await expect(tab.getByLabel("실패 0건")).toHaveCount(0);
});

test("알림 종은 읽지 않은 알림이 없으면 숫자를 표시하지 않는다", async ({ page }) => {
  await page.goto("/messages"); await loginAs(page, "관리자");
  const bell = page.getByRole("button", { name: "알림", exact: true });
  await expect(bell.locator("span")).toHaveText("1");
  await page.route(/\/api\/v1\/notifications(\?.*)?$/, route => route.fulfill({ json: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, unreadCount: 0 } }));
  await page.reload();
  await expect(bell).toBeVisible();
  await expect(bell.locator("span")).toHaveCount(0);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) test(`${viewport.width}px 오류 배너는 카드와 같은 폭이고 다시 불러오기와 오류 정보 복사를 배너 안에 둔다`, async ({ page }) => {
  await page.setViewportSize(viewport);
  let fail = true;
  await page.route(/\/api\/v1\/messages(\?.*)?$/, route => route.request().method() === "GET" && fail ? route.fulfill({ status: 503, json: {} }) : route.fallback());
  await page.goto("/messages"); await loginAs(page, "관리자");
  const banner = page.getByRole("alert").filter({ hasText: "다시 시도해 주세요" });
  await expect(banner.getByRole("button", { name: "다시 불러오기", exact: true })).toBeVisible();
  await expect(banner.getByRole("button", { name: "오류 정보 복사" })).toBeVisible();
  await expect(page.getByRole("button", { name: "다시 불러오기", exact: true })).toHaveCount(1);
  const bannerBox = (await banner.boundingBox())!;
  const cardBox = (await page.getByRole("article", { name: "발송 대상" }).boundingBox())!;
  const notice = (await page.getByRole("status").filter({ hasText: "연습 모드" }).boundingBox())!;
  expect(Math.round(bannerBox.x)).toBe(Math.round(cardBox.x));
  expect(Math.round(bannerBox.width)).toBe(Math.round(notice.width));
  expect(notice.height).toBeLessThanOrEqual(40);
  if (viewport.width >= 1280) {
    const retry = (await banner.getByRole("button", { name: "다시 불러오기", exact: true }).boundingBox())!;
    expect(retry.x).toBeGreaterThan(bannerBox.x + bannerBox.width / 2);
  }
  fail = false;
  await banner.getByRole("button", { name: "다시 불러오기", exact: true }).click();
  await expect(banner).toHaveCount(0);
});

test("선택 상자는 공용 화살표를, 라디오·체크박스는 선택 카드와 같은 강조색을 쓰고 두 열 첫 입력이 같은 높이에서 시작한다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/messages"); await loginAs(page, "관리자");
  const target = page.getByLabel("대상 조건");
  await expect(target).toHaveCSS("appearance", "none");
  expect(await target.evaluate(element => getComputedStyle(element).backgroundImage)).toContain("svg");
  const brand = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--brand").trim());
  const toRgb = (hex: string) => `rgb(${[1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16)).join(", ")})`;
  await expect(page.getByRole("radio", { name: /^문자만/ })).toHaveCSS("accent-color", toRgb(brand));
  await expect(page.getByRole("checkbox").first()).toHaveCSS("accent-color", toRgb(brand));
  await expect(page.locator("label").filter({ has: page.getByRole("radio", { name: /^문자만/ }) })).toHaveCSS("border-top-color", toRgb(brand));
  const [left, right] = await Promise.all([target.boundingBox(), page.getByLabel("제목", { exact: true }).boundingBox()]);
  expect(Math.abs(left!.y - right!.y)).toBeLessThanOrEqual(1);

  await page.goto("/counseling");
  await page.getByRole("button", { name: /새 상담 등록/ }).click();
  const dialog = page.getByRole("dialog");
  for (const control of [dialog.getByLabel("담당자"), dialog.getByLabel("다음 연락")]) {
    await expect(control).toHaveCSS("font-weight", "400");
    expect(Math.round((await control.boundingBox())!.height)).toBe(40);
  }
});

test("재원생 목록과 상세 조회 오류도 다시 불러오기를 배너 안에만 둔다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route(/\/api\/v1\/students(\/4)?(\?.*)?$/, route => route.request().method() === "GET" ? route.fulfill({ status: 503, json: {} }) : route.fallback());
  await page.goto("/students?student=4"); await loginAs(page, "관리자");
  const retries = page.getByRole("button", { name: "다시 불러오기", exact: true });
  await expect(retries.first()).toBeVisible();
  const count = await retries.count();
  expect(count).toBeGreaterThan(0);
  await expect(page.getByRole("alert").getByRole("button", { name: "다시 불러오기", exact: true })).toHaveCount(count);
});
