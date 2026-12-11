import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("처음 불러온 피드백은 미저장 변경 없이 바로 지난 학기로 이동한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { includeHistoricalFeedback: true });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  // Trigger as soon as the loaded controls enter the DOM, before passive draft synchronization.
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const select = document.querySelector<HTMLSelectElement>('[aria-label="학생 피드백 학기"]');
      const input = document.querySelector<HTMLTextAreaElement>('[aria-label="피드백 문자 내용"]');
      if (!select?.querySelector('option[value="100"]') || !input) return;
      observer.disconnect();
      select.value = "100";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole("button", { name: "보호자 연락", exact: true }).click();
  await expect(page.getByText("지난 학기 성장 기록입니다.")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "변경 내용을 버릴까요?" })).toHaveCount(0);
  await expect(page.getByLabel("학생 피드백 학기")).toHaveValue("100");
});

test("직접 수정한 피드백은 학기 이동에서 보호하고 버린 뒤에는 다시 경고하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { includeHistoricalFeedback: true });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("button", { name: "보호자 연락", exact: true }).click();
  const input = page.getByLabel("피드백 문자 내용");
  await expect(input).toHaveValue("학기 초 적응 상태를 기록한 초안입니다.");
  await input.fill("아직 저장하지 않은 피드백입니다.");
  const semester = page.getByLabel("학생 피드백 학기");
  const guard = page.getByRole("dialog", { name: "변경 내용을 버릴까요?" });
  await semester.selectOption("100");
  await guard.getByRole("button", { name: "계속 편집" }).click();
  await expect(input).toHaveValue("아직 저장하지 않은 피드백입니다.");
  await expect(semester).toHaveValue("101");
  await semester.selectOption("100");
  await guard.getByRole("button", { name: "변경 내용 버리기" }).click();
  await expect(page.getByText("지난 학기 성장 기록입니다.")).toBeVisible();
  await semester.selectOption("101");
  await expect(input).toHaveValue("학기 초 적응 상태를 기록한 초안입니다.");
  await semester.selectOption("100");
  await expect(page.getByText("지난 학기 성장 기록입니다.")).toBeVisible();
  await expect(guard).toHaveCount(0);
});
