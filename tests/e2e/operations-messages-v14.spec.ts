import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("UNKNOWN은 retryable 응답이어도 재시도하지 않고 조회만 한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page, { messageDeliveryStatus: "UNKNOWN" });
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "문자 기록" }).click();
  await expect(page.getByText("이미 발송됐을 수 있어 재시도할 수 없습니다.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "재시도", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "목록에서 삭제" })).toHaveCount(0);
  const refreshed = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/messages" && response.request().method() === "GET");
  await page.getByRole("button", { name: "발송 상태 새로고침" }).click(); await refreshed;
  expect(mock.getMessageMutations()).toEqual([]);
});

test("문자 발송 실패 뒤 초안과 멱등키를 보존하고 확인 후 재접수한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  let failedBody: Record<string, unknown> | null = null;
  await page.route("**/api/v1/messages/bulk", async (route) => {
    failedBody = route.request().postDataJSON();
    await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ message: "접수 상태를 확인하지 못했습니다." }) });
    await page.unroute("**/api/v1/messages/bulk");
  });
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByLabel("제목", { exact: true }).fill("긴 한국어 수업 일정 변경 안내");
  await page.getByLabel("발송 내용").fill("다음 주 수업은 같은 교실에서 진행합니다.");
  await page.getByRole("list", { name: "발송 대상 학생" }).getByRole("checkbox").first().check();
  await expect(page.getByRole("button", { name: "발송 접수", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "발송 내용 확인", exact: true }).click();
  await page.getByRole("button", { name: "발송 접수", exact: true }).click();
  await expect(page.getByLabel("제목", { exact: true })).toHaveValue("긴 한국어 수업 일정 변경 안내");
  await expect(page.getByRole("button", { name: "발송 접수", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "발송 접수", exact: true }).click();
  await expect(page.getByText("문자 캠페인을 접수했습니다.")).toBeVisible();
  expect(mock.getMessageMutations()).toHaveLength(1);
  expect(mock.getMessageMutations()[0].body?.idempotencyKey).toBe(failedBody?.idempotencyKey);
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
  test(`운영·문자 화면 직접 URL과 배치 ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/operations"); await loginAs(page, "관리자");
    if (viewport.width <= 1000) await page.getByRole("button", { name: "기록 쓰기" }).click();
    await page.getByLabel("공유할 내용").fill("긴 한국어 운영기록을 여러 줄로 입력합니다. 다음 수업 준비물과 보호자 연락 내용을 확인해 주세요.\n둘째 줄도 같은 방향으로 읽을 수 있어야 합니다.");
    await page.screenshot({ path: `/tmp/505-visual/operations-${viewport.width}.png`, fullPage: true });
    await page.getByLabel("공유할 내용").press("Control+Enter");
    await expect(page.getByText("운영기록을 저장했습니다.")).toBeVisible();
    await expect(page.getByLabel("공유할 내용")).toHaveValue("");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.goto("/messages");
    await expect(page.getByRole("heading", { name: "문자 작성" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (viewport.width === 1280) {
      const boxes = await Promise.all(["대상 선택", "문자 작성"].map((name) => page.getByRole("heading", { name }).boundingBox()));
      expect(Math.max(...boxes.map((box) => box!.y)) - Math.min(...boxes.map((box) => box!.y))).toBeLessThanOrEqual(2);
      expect(boxes[0]!.x).toBeLessThan(boxes[1]!.x);
    }
    await page.getByLabel("제목", { exact: true }).focus();
    await expect(page.getByLabel("제목", { exact: true })).toBeFocused();
    await page.screenshot({ path: `/tmp/505-visual/messages-${viewport.width}.png`, fullPage: true });
  });
}

test("운영기록 저장 실패는 초안을 유지하고 어제 날짜는 한국 날짜의 하루 전이다", async ({ page }) => {
  await page.goto("/operations"); await loginAs(page, "관리자");
  const today = await page.getByLabel("운영기록 날짜").inputValue();
  const previous = new Date(`${today}T12:00:00+09:00`); previous.setUTCDate(previous.getUTCDate() - 1);
  await page.getByRole("button", { name: "어제", exact: true }).click();
  await expect(page.getByLabel("운영기록 날짜")).toHaveValue(previous.toISOString().slice(0, 10));
  await page.route("**/api/v1/operation-logs", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ message: "저장하지 못했습니다." }) });
  });
  await page.getByLabel("공유할 내용").fill("실패해도 보존할 기록");
  await page.getByRole("button", { name: "공유 내용 저장" }).click();
  await expect(page.getByText(/입력 내용은 유지했습니다/)).toBeVisible();
  await expect(page.getByLabel("공유할 내용")).toHaveValue("실패해도 보존할 기록");
});
