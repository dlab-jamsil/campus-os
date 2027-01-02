import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) test(`${viewport.width}px 학생 상세에서 대회 참가·수상 기록을 추가·수정·삭제한다`, async ({ page }) => {
  await page.setViewportSize(viewport);
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/students"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await page.getByRole("row", { name: /샘플학생01/ }).click();
  await page.getByRole("tab", { name: "학습", exact: true }).click();
  const panel = page.getByRole("article", { name: "대회 기록" });
  await expect(panel.getByText("등록된 대회 기록이 없습니다.")).toBeVisible();

  // 등록된 대회를 연결한다.
  await panel.getByRole("button", { name: "대회 기록 추가" }).click();
  let dialog = page.getByRole("dialog", { name: "대회 기록 추가" });
  await dialog.getByLabel("대회", { exact: true }).selectOption({ label: "NYPC · 넥슨" });
  await dialog.getByLabel("참가일").fill("2026-08-22");
  await dialog.getByLabel("부문·종목").fill("초등부");
  await dialog.getByLabel("결과", { exact: true }).selectOption("AWARDED");
  const save = dialog.getByRole("button", { name: "저장", exact: true });
  await expect(save).toBeDisabled();
  await dialog.getByLabel(/수상명/).fill("장려상");
  await save.click();
  await expect(page.getByText("대회 기록을 추가했습니다.")).toBeVisible();
  await expect(panel.getByText("2026-08-22 · 초등부 · 수상 · 장려상")).toBeVisible();

  // 목록에 없는 대회를 직접 입력한다.
  await panel.getByRole("button", { name: "대회 기록 추가" }).click();
  dialog = page.getByRole("dialog", { name: "대회 기록 추가" });
  await dialog.getByLabel("대회", { exact: true }).selectOption({ label: "목록에 없는 대회 직접 입력" });
  await dialog.getByLabel("대회명").fill("교내 코딩 축제");
  await dialog.getByLabel("참가일").fill("2026-10-03");
  await dialog.getByRole("button", { name: "저장", exact: true }).click();
  await expect(panel.getByText("교내 코딩 축제", { exact: true })).toBeVisible();

  await panel.getByRole("button", { name: "교내 코딩 축제 기록 수정" }).click();
  dialog = page.getByRole("dialog", { name: "대회 기록 수정" });
  await dialog.getByLabel("결과", { exact: true }).selectOption("FINALIST");
  await dialog.getByRole("button", { name: "저장", exact: true }).click();
  await expect(panel.getByText("2026-10-03 · 본선 진출")).toBeVisible();

  await panel.getByRole("button", { name: "교내 코딩 축제 기록 수정" }).click();
  await page.getByRole("dialog", { name: "대회 기록 수정" }).getByRole("button", { name: "기록 삭제" }).click();
  await page.getByRole("dialog", { name: "대회 기록을 삭제할까요?" }).getByRole("button", { name: "기록 삭제" }).click();
  await expect(panel.getByText("교내 코딩 축제", { exact: true })).toHaveCount(0);

  const writes = mock.getContestRecordMutations();
  expect(writes.map(item => item.method)).toEqual(["POST", "POST", "PUT", "DELETE"]);
  expect(writes[0].body).toEqual(expect.objectContaining({ contestId: 1401, contestName: null, result: "AWARDED", award: "장려상", division: "초등부" }));
  expect(writes[1].body).toEqual(expect.objectContaining({ contestId: null, contestName: "교내 코딩 축제", result: "PARTICIPATED" }));
  expect(writes[2].body).toEqual(expect.objectContaining({ result: "FINALIST", version: 0 }));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("관리자는 자격증 연결 과정·준비 학생 수와 선택 대회의 참가 학생·접수 상태를 비교한다", async ({ page }) => {
  await page.unroute("**/api/v1/**");
  await installAuthMock(page, { certificationLearningFailureId: 1202, contestRegistrationsFailureOnce: true });
  await page.goto("/certifications"); await loginAs(page, "관리자");
  const table = page.getByRole("table", { name: "자격증 관리 목록" });
  const cos = table.getByRole("row").filter({ hasText: "COS 3급" });
  await expect(cos.getByRole("cell").nth(0)).toContainText("YBM");
  await expect(cos.getByRole("cell").nth(1)).toHaveText(/Python C1/);
  await expect(cos.getByRole("cell").nth(2)).toHaveText(/3명/);
  // 학습 데이터 조회에 실패한 자격증은 0명으로 꾸미지 않습니다.
  const pro = table.getByRole("row").filter({ hasText: "COS Pro 3급" });
  await expect(pro.getByRole("cell").nth(1)).toHaveText(/확인 불가/);
  await expect(pro.getByRole("cell").nth(2)).toHaveText(/확인 불가/);

  await page.goto("/contests");
  const list = page.getByRole("navigation", { name: "대회 선택" });
  const nypc = list.getByRole("button").filter({ hasText: "NYPC" });
  await expect(nypc).toContainText("참가 확인 불가");
  const panel = page.getByRole("region", { name: /NYPC 참가 학생/ });
  await expect(panel.getByRole("alert")).toContainText("참가 명단을 불러오지 못했습니다.");
  await panel.getByRole("button", { name: "다시 불러오기" }).click();
  await expect(nypc).toContainText("참가 2명");
  await expect(list.getByRole("button").filter({ hasText: "KOI 준비반" })).toContainText("참가 학생 없음");
  const rows = panel.getByRole("list", { name: "NYPC 참가 학생" }).getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("샘플학생01");
  await expect(rows.nth(0)).toContainText("수상 · 장려상");
  await expect(rows.nth(0).locator(".status-badge")).toHaveText("접수 완료");
  await expect(rows.nth(1)).toContainText("결과 미연결");
  await expect(rows.nth(1).locator(".status-badge")).toHaveText("준비 중");
  await expect(rows.nth(2).locator(".status-badge")).toHaveText("취소");
  await expect(panel.getByRole("button", { name: "참가 학생 추가" })).toBeVisible();

  await list.getByRole("button").filter({ hasText: "KOI 준비반" }).click();
  await expect(page.getByRole("region", { name: /KOI 준비반 참가 학생/ })).toContainText("아직 접수 명단에 등록한 학생이 없습니다.");
});
