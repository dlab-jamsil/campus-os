import { addLessonQuestion, openExerciseSettings, openPaper } from "./support/lesson-authoring";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

type Question = { id: string; type: string; kind: string; choices: string[] };
type SavedUnit = { contentBlocks: Question[]; answerRules: { blockId: string; acceptedAnswers: string[] }[] | null };

for (const width of [1280, 768, 390]) {
  for (const change of ["삭제", "서술형 전환", "본문 복원"] as const) {
    test(`${width}px 본문 Markdown 편집 중 ${change}에 맞춰 문제와 정답을 저장한다`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
      await page.unroute("**/api/v1/**");
      const mock = await installAuthMock(page);
      await page.route("**/api/v1/lessons/201", route => {
        if (route.request().method() !== "PUT") return route.fallback();
        const units = route.request().postDataJSON().units as SavedUnit[];
        const invalid = units.some(unit => unit.answerRules?.some(rule => !unit.contentBlocks.some(block => block.type === "question" && block.kind !== "essay" && block.id === rule.blockId)));
        return invalid ? route.fulfill({ status: 400, json: { message: "정답 규칙에 연결된 문제를 확인해 주세요." } }) : route.fallback();
      });
      await page.goto("/lessons?collection=601&chapter=201&page=401");
      await loginAs(page, "관리자");
      const header = page.getByTestId("lesson-book-header");
      const title = await header.locator('[aria-current="page"]').boundingBox();
      expect(title).not.toBeNull();
      for (const name of ["강의 목차로 돌아가기", width <= 900 ? "목차 열기" : "목차 닫기"]) {
        const button = header.getByRole("button", { name, exact: true });
        await expect(button).toBeInViewport();
        const box = await button.boundingBox();
        expect(box).not.toBeNull();
        const overlap = title && box && title.x < box.x + box.width && title.x + title.width > box.x && title.y < box.y + box.height && title.y + title.height > box.y;
        expect(overlap, `제목과 ${name} 버튼은 겹치지 않아야 합니다.`).toBe(false);
      }
      await page.getByRole("button", { name: "챕터 편집", exact: true }).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
      await addLessonQuestion(page);
      await page.getByLabel("문제 내용", { exact: true }).fill("올바른 선택지는?");

      await page.getByRole("radio", { name: "1번을 정답으로" }).check();
      await page.getByRole("button", { name: "저장", exact: true }).click();
      await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toBeVisible();
      await openPaper(page);
      await page.getByRole("tab", { name: "Markdown 편집", exact: true }).click();
      const markdown = page.getByLabel("교안 Markdown", { exact: true });
      const original = await markdown.inputValue();
      await expect(markdown).not.toHaveValue(/:::question/);
      if (change !== "본문 복원") await openExerciseSettings(page);
      if (change === "삭제") {
        await page.getByRole("button", { name: "문제 삭제", exact: true }).click();
        await page.getByRole("dialog").getByRole("button", { name: "문제 삭제", exact: true }).click();
      }
      if (change === "서술형 전환") await page.getByLabel("문제 유형", { exact: true }).selectOption("essay");
      await openPaper(page);
      await markdown.fill(original + "\n\n본문 수정 중");
      if (change === "본문 복원") await markdown.fill(original);
      await page.getByRole("button", { name: "저장", exact: true }).click();
      await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toBeVisible();
      const unit = (mock.getLessonMutations().at(-1)!.units as SavedUnit[])[0];
      if (change === "본문 복원") expect(unit.answerRules).toEqual([{ blockId: expect.any(String), acceptedAnswers: ["선택지 1"], caseSensitive: false }]);
      else expect(unit.answerRules).toBeNull();
      expect(unit.contentBlocks.filter(block => block.type === "question")).toHaveLength(change === "삭제" ? 0 : 1);
      await expect(page.getByRole("alert")).toHaveCount(0);
      if (change === "서술형 전환") {
        await openExerciseSettings(page);

        await expect(page.getByText("학생이 제출하면 학습 현황에 확인 대기로 표시됩니다. 교사가 확인하면 완료됩니다.", { exact: true })).toBeVisible();
        await page.getByRole("textbox", { name: "문제 내용", exact: true }).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `.impeccable/review/markdown-fixed-${width}.png`, fullPage: true });
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    });
  }

  test(`${width}px 중첩 코드 예제가 포함된 Markdown 세 개를 연속 등록한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
    await page.unroute("**/api/v1/**");
    const mock = await installAuthMock(page);
    await page.goto("/lessons?collection=601&view=import");
    await loginAs(page, "관리자");
    const source = ["# 코드 예제", "## 코드 설명", "````text", "```python", "## 코드 안 주석", "print(1)", "```", "````", "## 마무리", "본문"].join("\n");
    await page.getByLabel("Markdown 파일 선택", { exact: true }).setInputFiles([1, 2, 3].map(index => ({ name: `${index}.md`, mimeType: "text/markdown", buffer: Buffer.from(source) })));
    await expect(page.getByRole("heading", { name: "2. 마무리", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: /코드 안 주석/ })).toHaveCount(0);
    await page.screenshot({ path: `.impeccable/review/import-fixed-${width}.png`, fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.getByRole("button", { name: "3개 챕터 등록", exact: true }).click();
    await expect(page.getByText("3/3개 챕터 등록", { exact: true })).toBeVisible();
    expect(mock.getLessonMutations()).toHaveLength(3);
    for (const lesson of mock.getLessonMutations()) {
      const units = lesson.units as SavedUnit[];
      expect(units).toHaveLength(2);
      expect(units[0].contentBlocks[0]).toMatchObject({ type: "code", code: "```python\n## 코드 안 주석\nprint(1)\n```" });
    }
  });
}
