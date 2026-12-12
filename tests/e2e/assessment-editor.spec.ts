import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

for (const viewport of [{ width: 1280, height: 800 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) test(`${viewport.width}px 진단 테스트를 목차로 이동하며 문항을 편집하고 저장한다`, async ({ page }) => {
  await page.setViewportSize(viewport);
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/testing"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: /Python 기초 진단/ }).click();
  await page.getByRole("button", { name: "편집", exact: true }).click();
  const toc = page.getByRole("navigation", { name: "문항 목차" });
  const initial = await toc.getByRole("listitem").count();
  await expect(page.getByText(new RegExp(`${initial}문항 · 총 \\d+점`))).toBeVisible();

  // 객관식에는 시작 코드 입력이 없고, 코드 문항으로 바꾸면 보인다.
  await expect(page.getByRole("textbox", { name: "시작 코드" })).toHaveCount(0);
  await page.getByRole("radio", { name: "코드 입력" }).click();
  await expect(page.getByRole("textbox", { name: "시작 코드" })).toBeVisible();
  await expect(page.getByText("코드 문항은 강사가 답안을 보고 점수를 줍니다.")).toBeVisible();
  await page.getByRole("textbox", { name: "시작 코드" }).fill("print('hello')");
  await page.getByRole("textbox", { name: "문제", exact: true }).fill("반복문으로 1부터 5까지 출력하세요.");

  // 문항을 추가하면 새 문항으로 이동하고, 빈 정답은 저장 전에 알려 준다.
  await toc.getByRole("button", { name: "문항 추가" }).click();
  const added = initial + 1;
  await expect(page.getByRole("heading", { level: 3, name: `문항 ${added}` })).toBeVisible();
  await page.getByRole("radio", { name: "단답" }).click();
  await expect(page.getByRole("list", { name: `문항 ${added} 확인할 점` })).toContainText("자동 채점 정답을 입력해 주세요.");
  await expect(page.getByRole("button", { name: "초안 저장", exact: true })).toBeDisabled();
  await expect(page.getByRole("status").filter({ hasText: "저장하려면" })).toContainText(`문항 ${added}`);
  await page.getByRole("textbox", { name: "자동 채점 정답" }).fill("print");
  await expect(page.getByRole("list", { name: `문항 ${added} 확인할 점` })).toHaveCount(0);

  // 미리보기는 학생이 볼 모습을 보여 준다.
  await page.getByRole("button", { name: "학생 화면" }).click();
  await expect(page.getByRole("complementary", { name: "학생에게 보이는 모습" })).toContainText(`문항 ${added} · 단답 · 5점`);

  // 복제·이동·삭제
  await page.getByRole("button", { name: `문항 ${added} 복제` }).click();
  await expect(page.getByRole("heading", { level: 3, name: `문항 ${added + 1}` })).toBeVisible();
  await page.getByRole("button", { name: `문항 ${added + 1} 위로 이동` }).click();
  await expect(page.getByRole("heading", { level: 3, name: `문항 ${added}` })).toBeVisible();
  await page.getByRole("button", { name: `문항 ${added} 삭제` }).click();
  await page.getByRole("dialog", { name: `문항 ${added}을 삭제할까요?` }).getByRole("button", { name: "문항 삭제" }).click();
  await expect(toc.getByRole("listitem")).toHaveCount(added);

  await toc.getByRole("button", { name: /^1 / }).click();
  await expect(page.getByRole("textbox", { name: "문제", exact: true })).toHaveValue("반복문으로 1부터 5까지 출력하세요.");
  await toc.getByRole("button", { name: /점수대별 추천 수업/ }).click();
  await expect(page.getByRole("heading", { level: 3, name: "점수대별 추천 수업" })).toBeVisible();

  await page.getByLabel("테스트명", { exact: true }).fill("Python 반복문 진단");
  const save = page.getByRole("button", { name: "초안 저장", exact: true });
  await expect(save).toBeInViewport();
  await save.click();
  await expect(page.getByText("저장하지 않은 변경")).toHaveCount(0);
  const saved = mock.getAssessmentMutations().find(item => item.method === "PUT");
  expect(saved?.body).toEqual(expect.objectContaining({ title: "Python 반복문 진단" }));
  const body = saved?.body as { questions: { type: string; order: number; starterCode: string | null }[] };
  expect(body.questions).toHaveLength(added);
  expect(body.questions.map(question => question.order)).toEqual([...Array(added).keys()].map(index => index + 1));
  expect(body.questions[0]).toEqual(expect.objectContaining({ type: "CODE", starterCode: "print('hello')" }));
  expect(body.questions[added - 1].type).toBe("SHORT_TEXT");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("진단 읽기·편집 패널은 기존 삭제와 취소 후 편집 상태를 유지한다", async ({ page }) => {
  let deletes = 0;
  await page.route("**/api/v1/assessments/*/permanent", route => {
    deletes++;
    return route.fulfill({ status: 204 });
  });
  await page.goto("/testing"); await loginAs(page, "관리자");
  await page.getByRole("button", { name: /Python 기초 진단/ }).click();
  await page.getByRole("button", { name: "편집", exact: true }).click();
  const remove = page.getByRole("button", { name: "Python 기초 진단 삭제", exact: true });
  await remove.click();
  const dialog = page.getByRole("dialog", { name: "Python 기초 진단 삭제", exact: true });
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  expect(deletes).toBe(0);
  await expect(page.getByLabel("테스트명", { exact: true })).toHaveValue("Python 기초 진단");
  await remove.click();
  await dialog.getByRole("button", { name: "삭제", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel("테스트명", { exact: true })).toHaveCount(0);
  await expect(remove).toHaveCount(0);
  expect(deletes).toBe(1);
});
