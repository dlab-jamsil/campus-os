import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("관리자는 학생 상세에서 외부 계정을 검색하고 추가·수정·보관한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  const mock = await installAuthMock(page);
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("tab", { name: "학습", exact: true }).click();

  const panel = page.getByRole("heading", { name: "외부 학습 계정" }).locator("xpath=../../..");
  await expect(panel.getByText("엔트리", { exact: true })).toBeVisible();
  await expect(panel.getByText("백준", { exact: true })).toBeVisible();
  await expect(panel.getByRole("link", { name: "로그인 페이지" }).first()).toHaveAttribute("href", "https://playentry.org/");
  await expect(panel.getByRole("link", { name: "비밀번호 재설정" })).toHaveAttribute("href", "https://playentry.org/forgot");
  await expect(panel.getByRole("button", { name: /비밀번호 보기/ })).toHaveCount(0);

  await panel.getByPlaceholder("사이트명 또는 로그인 ID 검색").fill("sample-boj");
  await expect(panel.getByText("백준", { exact: true })).toBeVisible();
  await expect(panel.getByText("엔트리", { exact: true })).toHaveCount(0);
  await panel.getByPlaceholder("사이트명 또는 로그인 ID 검색").fill("");

  await panel.getByRole("button", { name: "계정 추가" }).click();
  const createDialog = page.getByRole("dialog", { name: "새 계정 추가" });
  await createDialog.getByLabel("사이트명").fill("코드업");
  await createDialog.getByLabel("로그인 페이지").fill("javascript:alert(1)");
  await expect(createDialog.getByText("http 또는 https 주소를 입력해 주세요.")).toBeVisible();
  await expect(createDialog.getByRole("button", { name: "저장" })).toBeDisabled();
  await createDialog.getByLabel("로그인 페이지").fill("https://codeup.kr/");
  await createDialog.getByLabel("로그인 ID").fill("sample-codeup");
  await createDialog.getByLabel("비밀번호 재설정 주소").fill("https://codeup.kr/loginpage.php");
  await createDialog.getByRole("button", { name: "저장" }).click();
  await expect(page.getByText("외부 학습 계정을 추가했습니다.")).toBeVisible();
  await expect(panel.getByText("코드업", { exact: true })).toBeVisible();

  await panel.getByRole("button", { name: "엔트리 계정 수정" }).click();
  const editDialog = page.getByRole("dialog", { name: "계정 정보 수정" });
  await editDialog.getByLabel("계정 별칭").fill("수업용 계정");
  await editDialog.getByRole("button", { name: "저장" }).click();
  await expect(page.getByText("외부 학습 계정을 저장했습니다.")).toBeVisible();
  await expect(panel.getByText("수업용 계정", { exact: true })).toBeVisible();

  await panel.getByRole("button", { name: "백준 계정 수정" }).click();
  await page.getByRole("dialog", { name: "계정 정보 수정" }).getByRole("button", { name: "보관", exact: true }).click();
  await page.getByRole("dialog", { name: "계정을 보관할까요?" }).getByRole("button", { name: "보관", exact: true }).click();
  await expect(page.getByText("외부 학습 계정을 보관했습니다.")).toBeVisible();

  expect(mock.getExternalAccountMutations()).toEqual(expect.arrayContaining([
    expect.objectContaining({ path: "/api/v1/students/4/external-accounts", method: "POST", body: expect.objectContaining({ siteName: "코드업", loginId: "sample-codeup" }) }),
    expect.objectContaining({ path: "/api/v1/students/4/external-accounts/1501", method: "PUT", body: expect.objectContaining({ accountAlias: "수업용 계정", version: 0 }) }),
    expect.objectContaining({ path: "/api/v1/students/4/external-accounts/1502?version=0", method: "DELETE" }),
  ]));
  expect(JSON.stringify(mock.getExternalAccountMutations())).not.toContain("password\"");
});

test("비밀값 존재 여부만 표시하고 원문을 노출하지 않는다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { externalAccountHasSecret: true });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("tab", { name: "학습", exact: true }).click();

  const panel = page.getByRole("heading", { name: "외부 학습 계정" }).locator("xpath=../../..");
  await expect(panel.getByText("비밀번호 열람 준비 중")).toBeVisible();
  await expect(panel.getByRole("button", { name: /비밀번호 보기/ })).toHaveCount(0);
  await expect(panel).not.toContainText("password");
});

test("담당 강사는 외부 계정을 읽기만 하며 모바일에서도 계정 동작을 찾을 수 있다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { capabilities: ["STUDENT_RECORDS"] });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/students");
  await loginAs(page, "Young 강사");
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("tab", { name: "학습", exact: true }).click();

  const panel = page.getByRole("heading", { name: "외부 학습 계정" }).locator("xpath=../../..");
  await expect(panel.getByText("sample-student", { exact: true })).toBeVisible();
  await expect(panel.getByRole("button", { name: "계정 추가" })).toHaveCount(0);
  await expect(panel.getByRole("button", { name: /계정 수정/ })).toHaveCount(0);
  await expect(panel.getByRole("link", { name: "로그인 페이지" }).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("외부 계정의 빈 상태와 서버 오류에서 다음 행동을 안내한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { emptyExternalAccounts: true });
  await page.goto("/students");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("tab", { name: "학습", exact: true }).click();
  await expect(page.getByText("등록된 외부 학습 계정이 없습니다.")).toBeVisible();
  await expect(page.getByText("자주 사용하는 학습 사이트부터 추가해 주세요.")).toBeVisible();

  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { externalAccountFailureOnce: 429 });
  await page.reload();
  await page.getByRole("tab", { name: "학습", exact: true }).click();
  await expect(page.getByRole("button", { name: "다시 불러오기" }).last()).toBeVisible();
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`외부 계정 행은 학생 상세 패널 폭 ${viewport.width}px에서도 동작과 ID가 겹치지 않는다`, async ({ page }) => {
    await page.unroute("**/api/v1/**");
    await installAuthMock(page, { externalAccountHasSecret: true });
    await page.setViewportSize(viewport);
    await page.goto("/students");
    await loginAs(page, "관리자");
    await page.getByRole("button", { name: "목록", exact: true }).click();
    await page.getByRole("row", { name: /샘플학생01/ }).click();
    await page.getByRole("tab", { name: "학습", exact: true }).click();

    const panel = page.getByRole("heading", { name: "외부 학습 계정" }).locator("xpath=../../..");
    await expect(panel.getByRole("button", { name: "엔트리 삭제" })).toBeVisible();
    const rows = panel.locator("section");
    expect(await rows.count()).toBeGreaterThan(1);
    for (const row of await rows.all()) {
      const boxes = await row.evaluate((element) => {
        const box = (node: Element) => { const rect = node.getBoundingClientRect(); return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, label: node.getAttribute("aria-label") || node.textContent?.trim() || node.tagName }; };
        const items = [...element.querySelectorAll("strong, [class*='loginId'] > span, [class*='loginId'] > em, [class*='accountActions'] > *, [class*='verified']")].filter((node) => (node as HTMLElement).offsetParent !== null).map(box);
        return { row: box(element), items, overflow: element.scrollWidth - element.clientWidth };
      });
      expect(boxes.overflow).toBeLessThanOrEqual(0);
      for (const item of boxes.items) {
        expect(item.left, `${item.label} 왼쪽`).toBeGreaterThanOrEqual(boxes.row.left - 0.5);
        expect(item.right, `${item.label} 오른쪽`).toBeLessThanOrEqual(boxes.row.right + 0.5);
      }
      for (const [index, first] of boxes.items.entries()) for (const second of boxes.items.slice(index + 1)) {
        const overlaps = first.left < second.right - 0.5 && second.left < first.right - 0.5 && first.top < second.bottom - 0.5 && second.top < first.bottom - 0.5;
        expect(overlaps, `${first.label} ↔ ${second.label}`).toBe(false);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
