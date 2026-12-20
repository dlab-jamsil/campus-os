import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installProductionShapedMessages } from "./support/messages-production-shapes";

// #13: the messages page received 200 responses that older fixtures never produced and showed an error instead of the page.
test("운영 형태의 null·모르는 상태 응답에서도 문자 화면이 오류 없이 열린다", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await installProductionShapedMessages(page);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await expect(page.getByRole("tab", { name: "새 발송", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("제목", { exact: true })).toBeVisible();
  await expect(page.getByText("처리 결과를 확인하지 못했어요", { exact: false })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "화면을 표시하지 못했어요" })).toHaveCount(0);

  await page.getByRole("tab", { name: /문자 기록/ }).click();
  await expect(page.getByText("발송 기록 1건은 내용을 확인하지 못해 표시하지 않았어요.", { exact: false })).toBeVisible();
  const problems = page.getByRole("region", { name: "문제 건" });
  await expect(problems.getByText("샘플학생01 어머니")).toBeVisible();
  await page.getByText(/접수·대기 내역 2건/).click();
  await expect(page.getByText("학생 정보 없음 보호자", { exact: true })).toBeVisible();
  await expect(page.getByText("샘플보호자", { exact: false })).toHaveCount(0);
  await expect(page.locator("article[data-status='UNRECOGNIZED']").getByText("알 수 없음", { exact: true })).toBeVisible();

  await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  const list = page.getByLabel("템플릿 목록");
  await expect(list.getByRole("button", { name: /심사 안내.*알림톡 · 확인 필요/ })).toBeVisible();
  await list.getByRole("button", { name: /새 채널 안내.*알 수 없음 · 사용 중/ }).click();
  await expect(page.getByText("알 수 없음 템플릿", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "이 템플릿으로 작성" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "내용 수정" })).toHaveCount(0);

  await page.getByRole("tab", { name: "자동 알림", exact: true }).click();
  await expect(page.getByText("알 수 없음", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "화면을 표시하지 못했어요" })).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test("발송 화면은 randomUUID가 없는 브라우저에서도 열린다", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(Crypto.prototype, "randomUUID", { value: undefined, configurable: true }); });
  await installProductionShapedMessages(page);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await expect(page.getByLabel("제목", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "화면을 표시하지 못했어요" })).toHaveCount(0);
});
