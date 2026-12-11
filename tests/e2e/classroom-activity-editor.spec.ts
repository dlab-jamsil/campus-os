import { openExercisePane } from "./support/lesson-authoring";
import { expect, loginAs, test } from "./support/core-flow-fixture";
import { installDocumentLesson } from "./support/lesson-document-fixture";

for (const width of [1280, 768, 390]) {
  test(`${width}px 실습에서 줄 번호가 있는 코드를 바로 작성하고 상세 설정을 왕복한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    const fixture = await installDocumentLesson(page);
    const unit = fixture.getLesson().units[0];
    unit.contentBlocks = [{ id: "one", type: "code", purpose: "practice", language: "python", code: "print(1)" }];
    unit.settings = { subtitle: "", lessonType: "practice", graded: false };
    unit.gradingRules = [{ blockId: "one", tests: [{ input: "", expectedOutput: "1" }] }];
    unit.answerRules = [];
    await page.goto("/lessons?collection=601&chapter=201&page=401");
    await loginAs(page, "관리자");
    await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
    if (width <= 900) await openExercisePane(page);
    const pane = page.getByRole("complementary", { name: "문제와 실습 편집" });
    const code = pane.getByRole("textbox", { name: "시작 코드", exact: true });
    await expect(code).toHaveText("print(1)");
    const lineNumber = pane.locator(".cm-lineNumbers").getByText("1", { exact: true });
    const firstLine = code.locator(".cm-line").first();
    await expect(firstLine).toBeVisible();
    await expect.poll(async () => Math.abs((await firstLine.boundingBox())!.y - (await lineNumber.boundingBox())!.y)).toBeLessThan(2);
    await expect(pane.getByRole("tablist", { name: "문제 선택" })).toHaveCount(0);
    const area = (await pane.boundingBox())!,
      editor = (await code.boundingBox())!;
    expect(editor.y - area.y).toBeLessThan(150);
    expect(editor.height).toBeGreaterThan(area.height * 0.55);
    await code.fill("print(2)");
    await pane.getByRole("button", { name: "채점 테스트 (1)" }).click();
    await pane.getByLabel("Python 실습 1 테스트 1 기대 출력").fill("2");
    await pane.getByRole("button", { name: "실습 상세 설정" }).click();
    await pane.getByLabel("문제 탭 이름").fill("출력 바꾸기");
    await pane.getByRole("button", { name: "실습 상세 설정" }).click();
    await pane.getByRole("button", { name: "스타터 코드" }).click();
    await expect(code).toHaveText("print(2)");
    await page.getByRole("button", { name: "저장", exact: true }).click();
    await expect
      .poll(() => fixture.getLesson().units[0].contentBlocks[0])
      .toMatchObject({ code: "print(2)", tabTitle: "출력 바꾸기" });
    expect(fixture.getLesson().units[0].gradingRules[0].tests[0].expectedOutput).toBe("2");
  });
}

test("기본 실습 편집에서 보기를 삭제하고 연습장과 따라 만들기 단계를 이어서 작성한다", async ({ page }) => {
  const fixture = await installDocumentLesson(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page, "관리자");
  await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  const pane = page.getByRole("complementary", { name: "문제와 실습 편집" });
  await pane.getByRole("button", { name: "보기 추가" }).click();
  await pane.getByLabel("보기 3 내용").fill("세 번째 보기");
  await pane.getByRole("radio", { name: "3번을 정답으로" }).check();
  await pane.getByRole("button", { name: "보기 1 삭제" }).click();
  await expect(pane.getByRole("radio", { name: "2번을 정답으로" })).toBeChecked();
  await expect(pane.getByRole("button", { name: "보기 1 삭제" })).toBeDisabled();
  await pane.getByRole("button", { name: "자유 연습장", exact: true }).click();
  await pane.getByLabel("연습장 처음 글").fill("하나씩 써 보세요");
  await pane.getByRole("button", { name: "따라 만들기", exact: true }).click();
  await pane.getByLabel("따라 만들 Python 코드").fill("print(1)\n# ---\nprint(2)");
  await pane.getByRole("button", { name: "페이지에 단계 추가" }).click();
  await pane.getByRole("tab", { name: "2단계" }).click();
  await pane.getByRole("button", { name: "단계 완료 기준" }).click();
  await expect(pane.getByLabel("Python 실습 1 테스트 1 단계에 필요한 코드")).toHaveValue("print(1)\n\nprint(2)");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect
    .poll(() => fixture.getLesson().units[0].contentBlocks)
    .toContainEqual(expect.objectContaining({ padStarter: "하나씩 써 보세요" }));
  expect(fixture.getLesson().units[0].answerRules).toContainEqual(
    expect.objectContaining({ blockId: "choice", acceptedAnswers: ["세 번째 보기"] }),
  );
});
